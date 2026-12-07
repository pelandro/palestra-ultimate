// Motore di creazione delle schede: profili di prova A–J e casi limite (docs/PROGRAMMAZIONE.md, «Creazione guidata»).
// A–G controllano la bozza; H–J la progressione e l'adattamento sulle sedute svolte con una prescrizione della bozza.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO, CATALOGO_MAP } from '../public/js/core/catalog.js';
import { emptyProfile } from '../public/js/core/profile.js';
import { generaBozza, alternativePosto, sostituisciInBozza } from '../public/js/core/generatore.js';
import { contesto, volumeRiferimento } from '../public/js/core/obiettivi.js';
import { volumeFrazionario, muscoliDi } from '../public/js/core/muscoli.js';
import { durataSeduta } from '../public/js/core/durata.js';
import { statoAttrezzatura } from '../public/js/core/elenco.js';
import { valutaEsercizio } from '../public/js/core/progressione.js';
import { adattamentoScheda } from '../public/js/core/adattamento.js';
import { p } from '../public/js/core/parametri.js';

const exMap = CATALOGO_MAP;
const P = (x) => ({ ...emptyProfile(), ...x });
const bozza = (profilo, opzioni = {}) => generaBozza({ profilo, esercizi: CATALOGO, opzioni });
const tutti = (r) => r.draft.sessions.flatMap((s) => s.exercises);
const ex = (pe) => exMap.get(pe.exerciseId);
const minuti = (s) => durataSeduta(s, exMap).minuti;
const esplosivo = (e) => ['pliometria', 'potenza'].includes(e.categoria);
const pesante = (pe) => pe.ruolo === 'principale' || ex(pe).ruolo === 'principale';

const PROFILI = {
  A: P({ esperienzaPalestra: 'Nessuna o quasi', obiettivoPrimario: 'Massa muscolare', sport: 'Nessuno sport', giorniSettimana: 2, minutiSeduta: 60 }),
  B: P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Forza', obiettiviSecondari: ['massa'], sport: 'Nessuno sport', giorniSettimana: 4, minutiSeduta: 75, familiaritaRpe: 'Sì, abitualmente' }),
  C: P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', faseStagione: 'Preparazione', giorniSettimana: 2, minutiSeduta: 60, giorniCampo: [2, 4, 6], giorniPartita: [7], giorniDisponibili: [1, 2, 3, 4, 5] }),
  D: P({ esperienzaPalestra: 'Più di 3 anni', obiettivoPrimario: 'Potenza e velocità', obiettiviSecondari: ['forza'], sport: 'Ultimate', faseStagione: 'Fuori stagione', giorniSettimana: 3, minutiSeduta: 75, familiaritaRpe: 'Sì, abitualmente' }),
  E: P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', faseStagione: 'In stagione', giorniSettimana: 1, minutiSeduta: 45, giorniCampo: [2, 4], giorniPartita: [6] }),
  F: P({ esperienzaPalestra: '1–3 anni', obiettivoPrimario: 'Forma fisica generale', sport: 'Nessuno sport', giorniSettimana: 3, minutiSeduta: 45, attrezzatura: ['manubri', 'banda', 'corpo-libero'] }),
  G: P({ esperienzaPalestra: 'Meno di 1 anno', obiettivoPrimario: 'Prestazione nello sport', sport: 'Ultimate', giorniSettimana: 2, minutiSeduta: 60, zoneDelicate: ['ginocchio', 'schiena'], eserciziEvitati: ['back_squat', 'deadlift'] }),
};

test('A · principiante, massa, nessuno sport: lineare a ripetizioni fisse, niente salti, serie prudenti, nel tempo', () => {
  const r = bozza(PROFILI.A);
  assert.equal(r.metodo.tipo, 'lineare');
  assert.equal(r.draft.sessions.length, 2);
  for (const pe of tutti(r)) {
    assert.ok(!esplosivo(ex(pe)), `${pe.exerciseId}: niente salti né potenza senza sport di campo`);
    assert.ok((ex(pe).level || 1) <= 2, `${pe.exerciseId}: livello oltre 2 per chi inizia`);
    if (ex(pe).categoria === 'forza' && ex(pe).measure === 'kg_reps' && pesante(pe)) {
      assert.ok(pe.sets <= p('prescrizione.serieMaxPrincipiante'));
      assert.equal(pe.repsMin, pe.repsMax, `${pe.exerciseId}: ripetizioni fisse nella lineare`);
    }
    assert.ok(!(pe.rpe >= 10), 'mai al cedimento');
  }
  for (const s of r.draft.sessions) assert.ok(minuti(s) <= 60, `${s.name}: ${minuti(s)} min`);
  assert.ok(!r.controlli.some((c) => c.id === 'copertura'), 'senza sport di campo niente controllo di copertura per l\'Ultimate');
});

test('B · forza, intermedio, 4 sedute: ondulata, squat e stacco in almeno 2 sedute, fascia di forza, nel tempo', () => {
  const r = bozza(PROFILI.B);
  assert.equal(r.metodo.tipo, 'ondulata');
  const sedutePattern = (pt) => r.draft.sessions.filter((s) => s.exercises.some((pe) => pesante(pe) && ex(pe).pattern === pt)).length;
  assert.ok(sedutePattern('squat') >= p('dose.forzaEsposizioni'), 'squat in almeno 2 sedute');
  assert.ok(sedutePattern('hinge') >= p('dose.forzaEsposizioni'), 'stacco in almeno 2 sedute');
  assert.ok(tutti(r).some((pe) => pe.repsMin === p('scopo.forzaRepsMin') && pe.repsMax === p('scopo.forzaRepsMax')), 'una prescrizione nella fascia di forza');
  assert.ok(tutti(r).some((pe) => pe.repsMin === p('scopo.moderataRepsMin')), 'seconda seduta moderata (ondulata)');
  for (const s of r.draft.sessions) assert.ok(minuti(s) <= 75, `${s.name}: ${minuti(s)} min`);
  // con esperienza la forza principale usa un esercizio caricabile, non il più semplice
  assert.ok(tutti(r).some((pe) => ['back_squat', 'front_squat'].includes(pe.exerciseId)));
});

test('C · Ultimate in preparazione con campo e partita: giorni lontani dalla partita, prevenzione, salti', () => {
  const r = bozza(PROFILI.C);
  const giorni = r.draft.sessions.map((s) => s.weekdays[0]);
  assert.ok(giorni.every((g) => PROFILI.C.giorniDisponibili.includes(g)), `giorni disponibili: ${giorni}`);
  for (const s of r.draft.sessions) {
    const g = s.weekdays[0];
    const duro = s.exercises.some((pe) => pesante(pe) || esplosivo(ex(pe)));
    assert.ok(!(duro && (g === 7 || g === 6 || g === 5)), `${s.name}: forza o salti il giorno ${g}, nelle 48 ore prima della partita`);
  }
  assert.ok(tutti(r).some((pe) => ex(pe).categoria === 'prevenzione'), 'prevenzione nella settimana');
  assert.ok(tutti(r).some((pe) => esplosivo(ex(pe))), 'salti per chi gioca');
  assert.equal(new Set(giorni).size, giorni.length, 'mai due sedute nello stesso giorno');
});

test('D · esperto, potenza: esercizi esplosivi prima della forza, livello fino a 3', () => {
  const r = bozza(PROFILI.D);
  for (const s of r.draft.sessions) {
    // equilibrio e mobilità stanno a inizio seduta come attivazione (poca fatica): non contano per l'ordine salti → forza
    const idx = s.exercises.filter((pe) => ex(pe).pattern !== 'balance' && ex(pe).categoria !== 'mobilita').map((pe) => (esplosivo(ex(pe)) ? 0 : 1));
    assert.deepEqual(idx, [...idx].sort((a, b) => a - b), `${s.name}: i salti vanno all'inizio, da freschi`);
  }
  assert.ok(tutti(r).filter((pe) => esplosivo(ex(pe))).length >= r.draft.sessions.length, 'potenza in ogni seduta');
  assert.ok(tutti(r).every((pe) => (ex(pe).level || 1) <= 3));
});

test('E · in stagione, 1 seduta da 45 minuti: mantenimento, nel tempo, prevenzione tenuta', () => {
  const r = bozza(PROFILI.E);
  assert.equal(r.metodo.tipo, 'mantenimento');
  assert.equal(r.draft.sessions.length, 1);
  assert.ok(minuti(r.draft.sessions[0]) <= 45, `${minuti(r.draft.sessions[0])} min`);
  assert.ok(tutti(r).some((pe) => ex(pe).categoria === 'prevenzione'), 'la prevenzione non si toglie per il tempo');
  const rif = volumeRiferimento(contesto(PROFILI.E));
  assert.ok(Object.values(rif).every((x) => x.min <= p('dose.mantenimentoSerie')), 'riferimento al mantenimento');
});

test('F · attrezzatura limitata: solo esercizi fattibili', () => {
  const r = bozza(PROFILI.F);
  for (const pe of tutti(r)) assert.notEqual(statoAttrezzatura(ex(pe), PROFILI.F.attrezzatura), 'manca', pe.exerciseId);
  for (const s of r.draft.sessions) assert.ok(minuti(s) <= 45);
});

test('G · zone delicate ed esercizi evitati: mai gli evitati, avvisi sulle zone, nessuna diagnosi', () => {
  const r = bozza(PROFILI.G);
  const ids = tutti(r).map((pe) => pe.exerciseId);
  assert.ok(!ids.includes('back_squat') && !ids.includes('deadlift'));
  assert.ok(r.avvisiZone.length > 0, 'gli esercizi che caricano le zone si segnalano');
  assert.ok(r.avvisiZone.every((a) => a.zone.every((z) => ['ginocchio', 'schiena bassa'].includes(z))));
  const testo = JSON.stringify(r);
  assert.doesNotMatch(testo, /diagnosi:|tendinite|lesione|riabilitazione/i);
});

// ---- H–J: progressione e adattamento con una prescrizione presa dalla bozza
const riga = (x) => ({ id: `s${Math.random()}`, done: true, deletedAt: null, warmup: false, ...x });
const svolta = (date, pe, righe, extra = {}) => ({ id: `w-${date}`, date, startedAt: `${date}T10:00:00Z`, status: 'completata', source: { programId: 'prog1', sessionId: 'sA' }, durationMin: 55,
  entries: [{ exerciseId: pe.exerciseId, laterality: exMap.get(pe.exerciseId).laterality, measure: exMap.get(pe.exerciseId).measure, plan: pe, sets: righe }], ...extra });
const squatDellaBozza = () => tutti(bozza(PROFILI.B)).find((pe) => pe.exerciseId === 'back_squat' && pe.repsMax === p('scopo.forzaRepsMax'));

test('H · progressi rapidi: si sale solo dopo 2 sedute coerenti, mai dopo una sola né due volte di fila', () => {
  const pe = squatDellaBozza();
  assert.ok(pe, 'la bozza B ha uno squat di forza');
  const top = (d, kg) => svolta(d, pe, Array.from({ length: pe.sets }, () => riga({ load: kg, reps: pe.repsMax, rpe: pe.rpe })));
  assert.notEqual(valutaEsercizio({ pe, ex: exMap.get('back_squat'), workouts: [top('2026-11-02', 100)] }).azione, 'aumenta', 'una seduta non basta');
  const due = valutaEsercizio({ pe, ex: exMap.get('back_squat'), workouts: [top('2026-11-02', 100), top('2026-11-05', 100)] });
  assert.equal(due.azione, 'aumenta');
  // appena salito: una seduta al nuovo carico, anche perfetta, non basta per un altro aumento
  const dopo = valutaEsercizio({ pe, ex: exMap.get('back_squat'), workouts: [top('2026-11-02', 100), top('2026-11-05', 100), top('2026-11-09', due.carico.a)] });
  assert.notEqual(dopo.azione, 'aumenta');
});

test('I · stallo e fatica: sforzo alto per 2 sedute → scendere; un segnale solo non dà la settimana leggera', () => {
  const pe = squatDellaBozza();
  const dura = (d) => svolta(d, pe, Array.from({ length: pe.sets }, () => riga({ load: 100, reps: pe.repsMin, rpe: 10 })));
  const d = valutaEsercizio({ pe, ex: exMap.get('back_squat'), workouts: [dura('2026-11-02'), dura('2026-11-05')] });
  assert.equal(d.azione, 'riduci');
  assert.ok(d.carico.a < 100);
  const program = { id: 'prog1', name: 'B', activeVersionId: 'v1', planPeriods: [{ start: '2026-09-01', end: null }], versions: [{ id: 'v1', number: 1, sessions: [{ id: 'sA', name: 'A', weekdays: [1, 4], exercises: [pe] }] }] };
  const giorni = ['2026-11-05', '2026-11-09', '2026-11-12', '2026-11-16', '2026-11-19', '2026-11-23', '2026-11-26'];
  const r = adattamentoScheda({ program, workouts: giorni.map(dura), exMap, profile: {}, today: '2026-11-30' });
  assert.ok(!r.proposte.some((x) => x.id === 'leggera'), 'serve più di un segnale');
});

test('J · sedute saltate: nessuna valutazione con una sola seduta svolta e mai il recupero delle saltate', () => {
  const pe = squatDellaBozza();
  const ok = svolta('2026-11-05', pe, Array.from({ length: pe.sets }, () => riga({ load: 100, reps: pe.repsMax, rpe: pe.rpe })));
  const saltata = (d) => ({ id: `w-${d}`, date: d, status: 'saltata', source: { programId: 'prog1', sessionId: 'sA' }, entries: [] });
  assert.equal(valutaEsercizio({ pe, ex: exMap.get('back_squat'), workouts: [ok, saltata('2026-11-09'), saltata('2026-11-12')] }).azione, 'dati');
  const program = { id: 'prog1', name: 'B', activeVersionId: 'v1', planPeriods: [{ start: '2026-09-01', end: null }], versions: [{ id: 'v1', number: 1, sessions: [{ id: 'sA', name: 'A', weekdays: [1, 4], exercises: [pe] }] }] };
  const r = adattamentoScheda({ program, workouts: [ok, svolta('2026-11-19', pe, ok.entries[0].sets)], exMap, profile: {}, today: '2026-11-30' });
  assert.ok(r.segnali.some((x) => x.id === 'aderenza'));
  assert.ok(!r.proposte.some((x) => /recupera/i.test(x.testo) && !/non si recuperano/i.test(x.testo)));
});

// ---- casi limite
test('profilo vuoto: bozza generica con origini dichiarate (scelta dell\'app o mancante), mai un errore', () => {
  const r = bozza(emptyProfile());
  assert.ok(r.draft.sessions.length >= 1);
  const origini = new Map(r.contesto.map((d) => [d.chiave, d.origine]));
  assert.equal(origini.get('obiettivoPrimario'), 'predefinito');
  assert.equal(origini.get('esperienzaPalestra'), 'mancante');
  assert.ok(!r.contesto.some((d) => d.origine === 'dichiarato' && d.chiave !== 'sedute'), 'nulla risulta dichiarato se non lo è');
});

test('valori predefiniti dell\'interfaccia: si dichiarano «scelta dell\'app», non «dichiarato»', () => {
  const ctx = contesto({ ...emptyProfile(), giorniSettimana: 2, minutiSeduta: 60 }, { predefiniti: ['giorniSettimana', 'minutiSeduta'] });
  const o = new Map(ctx.dati.map((d) => [d.chiave, d.origine]));
  assert.equal(o.get('sedute'), 'predefinito');
  assert.equal(o.get('minuti'), 'predefinito');
});

test('catalogo vuoto: posti non riempiti dichiarati, nessun esercizio inventato', () => {
  const r = generaBozza({ profilo: PROFILI.C, esercizi: [] });
  assert.equal(tutti(r).length, 0);
  assert.ok(r.vuoti.length > 0);
});

test('stessa richiesta, stessa bozza; «Altri esercizi» cambia qualcosa senza cambiare la struttura', () => {
  const idsDi = (r) => r.draft.sessions.map((s) => s.exercises.map((pe) => pe.exerciseId).join(','));
  assert.deepEqual(idsDi(bozza(PROFILI.D)), idsDi(bozza(PROFILI.D)));
  const v1 = bozza(PROFILI.D, { variante: 1 });
  assert.notDeepEqual(idsDi(v1), idsDi(bozza(PROFILI.D)));
  assert.equal(v1.draft.sessions.length, bozza(PROFILI.D).draft.sessions.length);
});

test('sostituzione: stesso posto, filtri del profilo, risultato nuovo senza toccare il precedente', () => {
  const r = bozza(PROFILI.G);
  const pe = tutti(r).find((x) => ex(x).categoria === 'forza');
  const alt = alternativePosto(r, pe.id, { profilo: PROFILI.G, esercizi: CATALOGO });
  assert.ok(alt.length > 0 && alt.length <= p('motore.alternativePosto'));
  assert.ok(!alt.some((e) => PROFILI.G.eserciziEvitati.includes(e.id)), 'mai gli esercizi da evitare');
  const prima = JSON.stringify(r.draft);
  const r2 = sostituisciInBozza(r, pe.id, alt[0], { profilo: PROFILI.G, esercizi: CATALOGO });
  assert.equal(JSON.stringify(r.draft), prima, 'la bozza di prima non cambia');
  assert.ok(tutti(r2).some((x) => x.exerciseId === alt[0].id));
  assert.ok(!tutti(r2).some((x) => x.id === pe.id));
});

test('volume frazionario: le serie indirette contano metà, il riscaldamento mai', () => {
  const panca = CATALOGO.find((e) => e.id === 'barbell_bench_press');
  const m = muscoliDi(panca);
  assert.ok(m.diretti.includes('petto') && m.indiretti.includes('tricipiti'));
  const v = volumeFrazionario({ sessions: [{ weekdays: [1], exercises: [{ exerciseId: 'barbell_bench_press', sets: 4 }] }] }, exMap).muscoli;
  assert.equal(v.petto, 4);
  assert.equal(v.tricipiti, 4 * p('volume.pesoIndiretto'));
});

test('domande nascoste non decidono: senza sport i giorni di partita non spostano le sedute', () => {
  const base = P({ sport: 'Nessuno sport', giorniSettimana: 2, giorniDisponibili: [5, 6] });
  const ctx = contesto({ ...base, giorniPartita: [7] });
  assert.equal(ctx.partite.length, 1, 'il contesto legge il profilo così com\'è');
  // l'interfaccia passa i giorni di partita vuoti quando la domanda è nascosta (ui/guidata.js, profiloBozza)
  const r = bozza({ ...base, giorniPartita: [] });
  assert.ok(!r.controlli.some((c) => /partita/.test(c.id)));
});
