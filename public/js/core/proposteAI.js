// Proposte di schede da Claude (modalità MANUALE della v1): logica pura, senza rete né pagina.
//
// Flusso: riepilogo dati (buildSummary) → testo della richiesta (buildRequestText) → l'utente lo incolla
// in Claude → incolla la risposta → validazione rigorosa (validaRisposta) → controlli dell'app e confronto
// con la scheda attuale → approvazione dell'utente. Nulla entra nelle schede senza passare da qui e
// senza approvazione. Nessuna chiave API e nessuna chiamata di rete in questo modulo.
import { PROFILE_FIELDS } from './profile.js';
import { occurrences, resolvePlan, adherence } from './pianificazione.js';
import { isCounted, countedSets } from './calc.js';
import { describePlan } from './programs.js';
import { eventDays, isActive } from './eventi.js';
import { addDays } from './dates.js';
import { uid } from './ids.js';
import { BASE, BASE_IDS, testoBase } from './baseMetodologica.js';
import { RUOLI } from './catalogoNucleo.js';

const RUOLI_VALIDI = Object.keys(RUOLI);

export const SCHEMA_RICHIESTA = 1;
export const SCHEMA_RISPOSTA = 1;

export const LIMITI = {
  sedute: 7,
  eserciziPerSeduta: 14,
  serie: [1, 10],
  ripetizioni: [1, 100],
  durataSec: [1, 600],
  rpe: [1, 10],
  recuperoSec: [0, 600],
  testoBreve: 300,
  testoLungo: 2000,
  domande: 8,
};

// Dati del profilo senza i quali non si può costruire una scheda personale: se mancano, la richiesta
// chiede a Claude di fare domande invece di inventare.
const CRITICI = ['esperienzaPalestra', 'giorniSettimana', 'minutiSeduta', 'attrezzatura', 'faseStagione', 'obiettivi'];
const ETICHETTA = Object.fromEntries(PROFILE_FIELDS.flatMap((g) => g.items.map((i) => [i.key, i.label])));

export const OPZIONI_PREDEFINITE = {
  profilo: true, // dati atleta (mai il nome)
  limitazioni: true, // limitazioni e infortuni che l'utente ha scritto (serve a escludere esercizi)
  note: false, // note libere: di norma non servono
  storico: true, // sedute recenti
  eventi: true, // tornei e attività
  test: true, // test atletici
  base: true, // base metodologica dalle ricerche dell'utente (testo fisso, nessun dato personale)
  generali: false, // anche gli esercizi generali (schiena, braccia, petto…): di default solo quelli per l'Ultimate
  periodoGiorni: 84,
  richiestaUtente: '',
};

const vuoto = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
const tondo = (n) => (typeof n === 'number' ? Math.round(n * 100) / 100 : n);
const senzaVuoti = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => !vuoto(v)));

// ---------------------------------------------------------------- riepilogo dei dati
export function sedutaPerAI(s) {
  return senzaVuoti({
    name: s.name,
    weekdays: s.weekdays,
    exercises: (s.exercises || []).map((pe) => senzaVuoti({
      exerciseId: pe.exerciseId, sets: pe.sets, repsMin: pe.repsMin, repsMax: pe.repsMax,
      durationMin: pe.durationMin, durationMax: pe.durationMax, rpe: pe.rpe, restSec: pe.restSec,
      intent: pe.intent, loadCriterion: pe.loadCriterion, progression: pe.progression,
    })),
  });
}

export function buildSummary(input, optIn = {}) {
  const o = { ...OPZIONI_PREDEFINITE, ...optIn };
  const { today, profile = {}, programs = [], workouts = [], events = [], tests = [], testTypes = [], exercises = [], versioneApp = '' } = input;
  const daGiorno = addDays(today, -o.periodoGiorni);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const tipiTest = new Map(testTypes.map((t) => [t.id, t]));

  // ---- atleta (mai il nome)
  const esclusi = new Set(['nome', ...(o.limitazioni ? [] : ['limitazioni']), ...(o.note ? [] : ['note'])]);
  let athlete = null;
  if (o.profilo) {
    athlete = {};
    for (const k of Object.keys(profile)) if (!esclusi.has(k) && !vuoto(profile[k])) athlete[k] = profile[k];
  }

  // ---- scheda attuale e versioni
  const cur = programs.find((p) => p.isCurrent && !p.archived) || null;
  let currentProgram = null;
  if (cur) {
    const v = cur.versions.find((x) => x.id === cur.activeVersionId) || cur.versions[cur.versions.length - 1];
    currentProgram = {
      name: cur.name, goal: cur.goal || undefined, version: v?.number,
      versions: cur.versions.map((x) => ({ number: x.number, createdAt: x.createdAt?.slice(0, 10), origin: x.origin, sessions: x.sessions.length })),
      sessions: (v?.sessions || []).map(sedutaPerAI),
    };
    currentProgram = senzaVuoti(currentProgram);
  }

  // ---- costanza e sedute recenti
  const live = workouts.filter((w) => w.status !== 'annullata');
  let adh = null;
  let recentWorkouts = [];
  if (o.storico) {
    const plan = resolvePlan(occurrences(programs, daGiorno, today), live, today);
    const a = adherence(plan.items, daGiorno, today, today);
    adh = a.planned ? { days: o.periodoGiorni, planned: a.planned, completed: a.completed, partial: a.partial, skipped: a.skipped, noOutcome: a.missing } : null;
    recentWorkouts = live
      .filter((w) => w.date >= daGiorno && w.date <= today && ['completata', 'parziale', 'saltata'].includes(w.status))
      .sort((a, b) => (a.date + (a.startedAt || '')).localeCompare(b.date + (b.startedAt || '')))
      .slice(-30)
      .map((w) => senzaVuoti({
        date: w.date, outcome: w.status, session: w.name, sessionRpe: w.sessionRpe, durationMin: w.durationMin,
        skipReason: w.status === 'saltata' ? w.skipReason : undefined,
        exercises: isCounted(w) ? (w.entries || []).map((e) => ({ e, sets: countedSets(e) })).filter((x) => x.sets.length).map(({ e, sets }) => ({
          exerciseId: e.exerciseId,
          sets: sets.map((s) => senzaVuoti({ kg: s.load > 0 ? tondo(s.load) : undefined, bodyweight: s.autoBodyweight ? true : undefined, reps: s.reps, sec: s.durationSec, rpe: s.rpe, rir: s.rir, side: s.side })),
        })) : undefined,
      }));
  }

  // ---- calendario sportivo
  let evs = [];
  if (o.eventi) {
    evs = events.filter((e) => isActive(e) && eventDays(e).some((d) => d >= addDays(today, -56) && d <= addDays(today, 150)))
      .map((e) => senzaVuoti({
        type: e.type, title: e.title, date: e.date, endDate: e.endDate !== e.date ? e.endDate : undefined, status: e.status,
        gamesPlanned: e.gamesPlanned, priority: e.priority,
        actual: e.actual ? senzaVuoti({ durationMin: e.actual.durationMin, rpe: e.actual.rpe, games: e.actual.games }) : undefined,
        // tornei registrati giornata per giornata: solo i numeri (mai le note)
        days: e.dailyActual ? Object.entries(e.dailyActual).sort(([a], [b]) => a.localeCompare(b)).map(([date, r]) => senzaVuoti({ date, games: r.games, durationMin: r.durationMin, rpe: r.rpe })) : undefined,
      }));
  }

  // ---- test atletici (con protocollo e lato)
  let testi = [];
  if (o.test) {
    testi = tests.filter((t) => !t.deletedAt).sort((a, b) => a.date.localeCompare(b.date)).slice(-30).map((t) => {
      const tipo = tipiTest.get(t.typeId);
      return senzaVuoti({ test: tipo?.label || t.typeId, value: t.value, unit: tipo?.unit, date: t.date, side: t.side, exerciseId: t.exerciseId, reps: t.reps, protocol: t.protocol });
    });
  }

  // ---- dati mancanti
  const missingData = [];
  const criticalMissing = [];
  for (const k of CRITICI) {
    if (vuoto(profile[k])) {
      criticalMissing.push(ETICHETTA[k]);
      missingData.push(`Profilo: ${ETICHETTA[k]}`);
    }
  }
  if (!workouts.some(isCounted)) missingData.push('Nessuna seduta registrata: i carichi di partenza non sono noti');
  if (o.eventi && !evs.length) missingData.push('Nessun torneo o evento inserito nel calendario');
  if (o.test && !testi.length) missingData.push('Nessun test atletico registrato');
  if (!o.profilo) criticalMissing.push('Dati atleta (non inclusi per scelta dell\'utente)');

  // Di default alla richiesta vanno solo gli esercizi del nucleo per l'Ultimate (gli esercizi personali dell'utente sì): quelli
  // generali si includono solo se lo chiede (`generali`), così le schede restano specifiche per l'Ultimate.
  const allowedExercises = exercises.filter((e) => !e.archived && (o.generali || e.ambito !== 'generale')).map((e) => senzaVuoti({
    id: e.id, name: e.name, category: e.categoria, group: e.gruppo, pattern: e.pattern, measure: e.measure, laterality: e.laterality, level: e.level, equipment: e.equipment,
  }));

  return senzaVuoti({
    schemaVersion: SCHEMA_RICHIESTA,
    type: 'training_plan_request',
    generatedOn: today,
    app: `Palestra Ultimate ${versioneApp}`.trim(),
    userRequest: String(o.richiestaUtente || '').trim().slice(0, 500),
    athlete,
    currentProgram,
    adherence: adh,
    recentWorkouts,
    events: evs,
    tests: testi,
    criticalMissing,
    missingData,
    allowedExercises,
  });
}

// Che cosa contiene la richiesta, in parole semplici (mostrato prima della copia).
export function riassuntoContenuto(summary, testo, { base = false } = {}) {
  const righe = [];
  const n = (x) => (Array.isArray(x) ? x.length : 0);
  if (summary.athlete) righe.push(`Dati atleta: ${Object.keys(summary.athlete).length} campi (mai il nome)`);
  else righe.push('Dati atleta: non inclusi');
  righe.push(summary.currentProgram ? `Scheda attuale: «${summary.currentProgram.name}», ${n(summary.currentProgram.sessions)} sedute` : 'Scheda attuale: nessuna');
  righe.push(`Sedute recenti: ${n(summary.recentWorkouts)}`);
  righe.push(`Tornei e attività: ${n(summary.events)}`);
  righe.push(`Risultati dei test: ${n(summary.tests)}`);
  righe.push(`Esercizi consentiti: ${n(summary.allowedExercises)} (solo nome e caratteristiche)`);
  righe.push(base ? `Base metodologica: ${BASE.length} punti dalle tue ricerche (testo fisso, nessun dato personale)` : 'Base metodologica: non inclusa');
  return { righe, caratteri: testo.length, tokenApprossimati: Math.ceil(testo.length / 3.5) };
}

// ---------------------------------------------------------------- testo della richiesta
const ESEMPIO_RISPOSTA = {
  type: 'plan',
  schemaVersion: SCHEMA_RISPOSTA,
  name: 'ESEMPIO DI FORMATO: nome della scheda',
  goal: 'Obiettivo in una frase',
  rationale: 'Perché questa impostazione, in 2-4 frasi, collegata ai dati ricevuti.',
  sessions: [{
    name: 'Seduta A',
    weekdays: [1, 4],
    exercises: [{
      exerciseId: 'ID_DALLA_LISTA_allowedExercises',
      sets: 3, repsMin: 5, repsMax: 6, rpe: 7, restSec: 150,
      intent: 'esecuzione controllata, risalita esplosiva',
      loadCriterion: 'carico con cui restano 2-3 ripetizioni in riserva',
      progression: 'quando tutte le serie arrivano a 6 ripetizioni con RPE 7, aumenta il carico di poco',
      rationale: 'Perché questo esercizio, con quale funzione.',
      alternatives: ['ALTRO_ID_DALLA_LISTA'],
      basis: ['MB6'],
    }],
  }],
  assumptions: ['Ipotesi fatte, per esempio sulla disponibilità o sull\'attrezzatura'],
  uncertainties: [{ topic: 'volume nelle settimane di gara', level: 'alta', note: 'Dipende da come recuperi.' }],
  missingData: ['Dati che avrebbero migliorato la proposta'],
  warnings: ['Avvertenze utili per l\'utente'],
  changes: [{ what: 'Cosa cambia rispetto alla scheda attuale', why: 'Perché' }],
};

export function buildRequestText(summary, { base = true } = {}) {
  const ci = summary.criticalMissing || [];
  const json = JSON.stringify(summary, null, 2);
  // l'esempio cita la base metodologica solo se è inclusa nella richiesta
  const esempio = base ? ESEMPIO_RISPOSTA : { ...ESEMPIO_RISPOSTA, sessions: ESEMPIO_RISPOSTA.sessions.map((x) => ({ ...x, exercises: x.exercises.map(({ basis, ...resto }) => resto) })) };
  return `Sei un preparatore atletico esperto di Ultimate Frisbee e di preparazione fisica per sport di squadra. Devi proporre una SCHEDA DI PALESTRA per un giocatore, usando solo i dati che trovi in fondo a questo messaggio (formato JSON, schemaVersion ${SCHEMA_RICHIESTA}). Non sei un medico né un fisioterapista.

REGOLE DI METODO
1. Non fare una scheda generica da bodybuilding. Considera come capacità complementari: forza, potenza, pliometria multidirezionale, lavoro unilaterale, decelerazione e frenata, core (anti-rotazione, anti-estensione, anti-flessione laterale), robustezza e prevenzione (ischiocrurali, adduttori, caviglie, ginocchia, spalle).
2. Non confondere le evidenze dirette sull'Ultimate con quelle derivate da calcio, pallamano o pallacanestro, e non attribuire alle fonti ciò che non dicono. Nessun esercizio è universalmente superiore a un altro (per esempio hip thrust contro squat). I derivati olimpici non sono indispensabili.
3. Lavoro rotazionale e lanci con palla medica possono essere complementari, ma NON promettere che migliorino il lancio del disco. La palestra non sostituisce allenamenti tecnici, frenate e cambi di direzione sul campo.
4. Evita il cedimento sistematico e un volume pliometrico eccessivo quando l'obiettivo è la qualità esplosiva. Cambia poche variabili per volta e spiega le progressioni.
5. Tieni conto di calendario, tornei, partite e allenamenti di Ultimate (campo "events"): carico prima delle gare, recupero dopo, ripresa graduale. Non dare regole rigide valide per tutti: proponi opzioni e spiega il motivo. Il carico effettivo conta solo se registrato (RPE × minuti).
6. Basa l'analisi sul lavoro REALMENTE svolto ("recentWorkouts", "adherence"), non su quello previsto. Una seduta saltata non è una seduta fatta e non va recuperata in blocco. Non presumere il motivo di una seduta saltata. Per le serie a corpo libero ("bodyweight": true) il carico è il peso corporeo.
7. Se l'utente segnala dolore, infortuni o limitazioni, NON fare diagnosi e NON proporre riabilitazione: scegli alternative prudenti, avvisa e suggerisci di rivolgersi a un professionista sanitario.
8. Ogni scelta importante deve avere un razionale breve e un livello di incertezza onesto (bassa, media o alta).
9. Usa SOLO esercizi presenti in "allowedExercises", citandoli con il loro "id" esatto. Non inventare esercizi, ID o dati.
10. NON inventare i dati mancanti.${base ? `
11. Appoggia le scelte alla BASE METODOLOGICA riportata qui sotto, prima dei dati (ricerche fornite dall'utente), rispettandone i livelli di evidenza; per ogni esercizio, se ti appoggi a un punto, citalo in "basis" con il suo ID (per esempio "MB6").` : ''}${ci.length ? `

DATI NECESSARI CHE MANCANO (campo "criticalMissing"): ${ci.join('; ')}.
Poiché mancano, NON proporre ancora la scheda: rispondi SOLO con il JSON di tipo "questions" qui sotto, con al massimo ${LIMITI.domande} domande brevi e mirate. L'utente risponderà nella stessa conversazione e poi potrai proporre la scheda.` : `

Se, leggendo i dati, ti manca un'informazione indispensabile (per esempio le settimane di gara o l'attrezzatura), NON inventarla: rispondi SOLO con il JSON di tipo "questions". Se hai abbastanza dati, anche con qualche lacuna, proponi la scheda e dichiara le lacune in "missingData" e le ipotesi in "assumptions".`}

COME RISPONDERE
Rispondi con UN SOLO oggetto JSON valido, senza testo prima o dopo (un blocco di codice è tollerato). Hai due possibilità.

A) Proposta di scheda ("type": "plan"). Limiti: da 1 a ${LIMITI.sedute} sedute; da 1 a ${LIMITI.eserciziPerSeduta} esercizi per seduta; "sets" da ${LIMITI.serie[0]} a ${LIMITI.serie[1]}; "repsMin"/"repsMax" da ${LIMITI.ripetizioni[0]} a ${LIMITI.ripetizioni[1]} (per esercizi a ripetizioni) oppure "durationMin"/"durationMax" da ${LIMITI.durataSec[0]} a ${LIMITI.durataSec[1]} secondi (per esercizi a tempo); "rpe" da ${LIMITI.rpe[0]} a ${LIMITI.rpe[1]}; "restSec" da ${LIMITI.recuperoSec[0]} a ${LIMITI.recuperoSec[1]}; "weekdays" 1=lunedì … 7=domenica (facoltativo; rispetta i giorni disponibili). Campi obbligatori: name, rationale, sessions (con name e exercises), per ogni esercizio exerciseId, sets, ripetizioni o durata e "rationale"; inoltre assumptions, uncertainties (almeno una, con topic e level), missingData e warnings (anche vuoti: []). Facoltativi: goal, intent, loadCriterion, progression, note, alternatives, changes${base ? ', basis (elenco di ID della base metodologica, per esempio ["MB6"])' : ''}.

Esempio SOLO del formato (non è una raccomandazione e i valori vanno sostituiti):
${JSON.stringify(esempio, null, 2)}

B) Domande di chiarimento ("type": "questions"):
{ "type": "questions", "schemaVersion": ${SCHEMA_RISPOSTA}, "questions": ["Domanda 1", "Domanda 2"] }

${base ? `${testoBase()}\n` : ''}DATI (JSON)
${json}
`;
}

// ---------------------------------------------------------------- lettura della risposta
// Estrae l'oggetto JSON da una risposta incollata: JSON puro, blocco di codice, o testo con un oggetto dentro.
export function estraiJson(testo) {
  let t = String(testo || '').replace(/^﻿/, '').trim();
  if (!t) return { error: 'Non hai incollato nulla.' };
  const prova = (s) => { try { return { obj: JSON.parse(s) }; } catch { return null; } };
  let r = prova(t);
  if (r) return r;
  const fence = t.match(/```(?:json|JSON)?\s*([\s\S]*?)```/);
  if (fence) { r = prova(fence[1].trim()); if (r) return r; }
  // primo oggetto bilanciato, consapevole delle stringhe
  const start = t.indexOf('{');
  if (start >= 0) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < t.length; i++) {
      const c = t[i];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) { r = prova(t.slice(start, i + 1)); if (r) return r; break; } }
    }
  }
  return { error: 'Non trovo un JSON valido nel testo. Controlla di aver copiato la risposta per intero, dall\'apertura «{» alla chiusura «}».' };
}

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const nonVuoto = (v) => typeof v === 'string' && v.trim().length > 0;
const intIn = (v, [a, b]) => Number.isInteger(v) && v >= a && v <= b;
const optInt = (v, lim) => v == null || intIn(v, lim);
const LIVELLI = ['bassa', 'media', 'alta'];

function testo(v, max, campo, errors, { obbligatorio = false, min = 1 } = {}) {
  if (v == null || v === '') { if (obbligatorio) errors.push(`${campo}: manca.`); return ''; }
  if (typeof v !== 'string') { errors.push(`${campo}: deve essere un testo.`); return ''; }
  const t = v.trim();
  if (obbligatorio && t.length < min) errors.push(`${campo}: troppo breve.`);
  if (t.length > max) errors.push(`${campo}: troppo lungo (massimo ${max} caratteri).`);
  return t;
}

function elencoTesti(v, campo, errors, max = LIMITI.testoBreve, maxN = 12) {
  if (!Array.isArray(v)) { errors.push(`${campo}: deve essere un elenco (anche vuoto: []).`); return []; }
  if (v.length > maxN) errors.push(`${campo}: troppe voci (massimo ${maxN}).`);
  return v.slice(0, maxN).map((x, i) => testo(x, max, `${campo}[${i + 1}]`, errors, { obbligatorio: true }));
}

// ctx: { knownIds:Set, profile?, esercizi?: Map(id → esercizio) }
export function validaRisposta(testoIncollato, ctx = {}) {
  const lett = estraiJson(testoIncollato);
  if (lett.error) return { ok: false, tipo: null, errors: [lett.error] };
  const r = lett.obj;
  const errors = [];
  if (!isObj(r)) return { ok: false, tipo: null, errors: ['Il testo non contiene un oggetto JSON.'] };
  if (r.schemaVersion != null && r.schemaVersion !== SCHEMA_RISPOSTA) errors.push(`schemaVersion ${r.schemaVersion} non supportato (atteso ${SCHEMA_RISPOSTA}).`);

  // ---- domande di chiarimento
  if (r.type === 'questions') {
    if (!Array.isArray(r.questions) || !r.questions.length) return { ok: false, tipo: 'questions', errors: ['«questions» deve contenere almeno una domanda.'] };
    const domande = elencoTesti(r.questions, 'questions', errors, LIMITI.testoBreve, LIMITI.domande);
    return errors.length ? { ok: false, tipo: 'questions', errors: errors.slice(0, 8) } : { ok: true, tipo: 'questions', domande, errors: [] };
  }
  if (r.type !== 'plan') return { ok: false, tipo: null, errors: [`«type» deve essere "plan" o "questions" (trovato: ${JSON.stringify(r.type ?? null)}).`] };

  // ---- proposta di scheda
  const known = ctx.knownIds || new Set();
  const name = testo(r.name, 80, 'name', errors, { obbligatorio: true });
  const goal = testo(r.goal, LIMITI.testoBreve, 'goal', errors);
  const rationale = testo(r.rationale, LIMITI.testoLungo, 'rationale', errors, { obbligatorio: true, min: 20 });
  const assumptions = elencoTesti(r.assumptions, 'assumptions', errors);
  const missingData = elencoTesti(r.missingData, 'missingData', errors);
  const warnings = elencoTesti(r.warnings, 'warnings', errors);
  const uncertainties = [];
  if (!Array.isArray(r.uncertainties) || !r.uncertainties.length) errors.push('uncertainties: serve almeno una voce con topic e level.');
  else r.uncertainties.slice(0, 12).forEach((u, i) => {
    const w = `uncertainties[${i + 1}]`;
    if (!isObj(u)) { errors.push(`${w}: deve essere un oggetto {topic, level, note}.`); return; }
    const topic = testo(u.topic, LIMITI.testoBreve, `${w}.topic`, errors, { obbligatorio: true });
    if (!LIVELLI.includes(u.level)) errors.push(`${w}.level: deve essere bassa, media o alta.`);
    uncertainties.push({ topic, level: u.level, note: testo(u.note, LIMITI.testoBreve, `${w}.note`, errors) });
  });
  const changes = [];
  if (r.changes != null) {
    if (!Array.isArray(r.changes)) errors.push('changes: deve essere un elenco.');
    else r.changes.slice(0, 20).forEach((c, i) => {
      if (!isObj(c)) { errors.push(`changes[${i + 1}]: deve essere {what, why}.`); return; }
      changes.push({ what: testo(c.what, LIMITI.testoBreve, `changes[${i + 1}].what`, errors, { obbligatorio: true }), why: testo(c.why, LIMITI.testoBreve, `changes[${i + 1}].why`, errors, { obbligatorio: true }) });
    });
  }

  const sedute = [];
  if (!Array.isArray(r.sessions) || !r.sessions.length) errors.push('sessions: serve almeno una seduta.');
  else {
    if (r.sessions.length > LIMITI.sedute) errors.push(`sessions: troppe sedute (massimo ${LIMITI.sedute}).`);
    r.sessions.slice(0, LIMITI.sedute).forEach((s, i) => {
      const ws = `Seduta ${i + 1}`;
      if (!isObj(s)) { errors.push(`${ws}: deve essere un oggetto.`); return; }
      const sname = testo(s.name, 60, `${ws}: name`, errors, { obbligatorio: true });
      let weekdays = [];
      if (s.weekdays != null) {
        if (!Array.isArray(s.weekdays) || s.weekdays.some((d) => !intIn(d, [1, 7])) || new Set(s.weekdays).size !== s.weekdays.length) errors.push(`${ws}: «weekdays» deve contenere numeri diversi da 1 (lunedì) a 7 (domenica).`);
        else weekdays = [...s.weekdays].sort((a, b) => a - b);
      }
      const esercizi = [];
      if (!Array.isArray(s.exercises) || !s.exercises.length) errors.push(`${ws}: serve almeno un esercizio.`);
      else {
        if (s.exercises.length > LIMITI.eserciziPerSeduta) errors.push(`${ws}: troppi esercizi (massimo ${LIMITI.eserciziPerSeduta}).`);
        s.exercises.slice(0, LIMITI.eserciziPerSeduta).forEach((e, j) => {
          const w = `${ws}, esercizio ${j + 1}`;
          if (!isObj(e)) { errors.push(`${w}: deve essere un oggetto.`); return; }
          if (typeof e.exerciseId !== 'string' || !known.has(e.exerciseId)) { errors.push(`${w}: esercizio sconosciuto «${e.exerciseId}» (si possono usare solo gli ID di allowedExercises).`); return; }
          if (!intIn(e.sets, LIMITI.serie)) errors.push(`${w}: «sets» deve essere un intero da ${LIMITI.serie[0]} a ${LIMITI.serie[1]}.`);
          const hasReps = e.repsMin != null || e.repsMax != null;
          const hasDur = e.durationMin != null || e.durationMax != null;
          if (!hasReps && !hasDur) errors.push(`${w}: indica ripetizioni (repsMin/repsMax) o durata (durationMin/durationMax).`);
          if (!optInt(e.repsMin, LIMITI.ripetizioni) || !optInt(e.repsMax, LIMITI.ripetizioni)) errors.push(`${w}: ripetizioni da ${LIMITI.ripetizioni[0]} a ${LIMITI.ripetizioni[1]}.`);
          if (e.repsMin != null && e.repsMax != null && e.repsMin > e.repsMax) errors.push(`${w}: repsMin supera repsMax.`);
          if (!optInt(e.durationMin, LIMITI.durataSec) || !optInt(e.durationMax, LIMITI.durataSec)) errors.push(`${w}: durata da ${LIMITI.durataSec[0]} a ${LIMITI.durataSec[1]} secondi.`);
          if (e.durationMin != null && e.durationMax != null && e.durationMin > e.durationMax) errors.push(`${w}: durationMin supera durationMax.`);
          if (e.rpe != null && !(typeof e.rpe === 'number' && e.rpe >= LIMITI.rpe[0] && e.rpe <= LIMITI.rpe[1])) errors.push(`${w}: rpe da ${LIMITI.rpe[0]} a ${LIMITI.rpe[1]}.`);
          if (!optInt(e.restSec, LIMITI.recuperoSec)) errors.push(`${w}: restSec da ${LIMITI.recuperoSec[0]} a ${LIMITI.recuperoSec[1]}.`);
          const erat = testo(e.rationale, LIMITI.testoBreve, `${w}: rationale`, errors, { obbligatorio: true, min: 5 });
          const alternatives = [];
          if (e.alternatives != null) {
            if (!Array.isArray(e.alternatives)) errors.push(`${w}: «alternatives» deve essere un elenco di ID.`);
            else for (const a of e.alternatives.slice(0, 6)) { if (!known.has(a)) errors.push(`${w}: alternativa sconosciuta «${a}».`); else alternatives.push(a); }
          }
          const basis = [];
          if (e.basis != null) {
            if (!Array.isArray(e.basis) || e.basis.length > 4) errors.push(`${w}: «basis» deve essere un elenco di al massimo 4 ID della base metodologica.`);
            else for (const b of e.basis) { if (!BASE_IDS.has(b)) errors.push(`${w}: punto della base sconosciuto «${b}» (ID validi: MB1…MB${BASE.length}).`); else if (!basis.includes(b)) basis.push(b); }
          }
          const exInfo = ctx.esercizi?.get?.(e.exerciseId);
          let ruolo = null;
          if (e.role != null) { if (RUOLI_VALIDI.includes(e.role)) ruolo = e.role; else errors.push(`${w}: «role» deve essere uno tra ${RUOLI_VALIDI.join(', ')}.`); }
          esercizi.push({
            id: uid('pe'), exerciseId: e.exerciseId, sets: e.sets, basis,
            perLato: exInfo?.laterality === 'unilaterale', ...(ruolo ? { ruolo } : {}),
            repsMin: e.repsMin ?? null, repsMax: e.repsMax ?? e.repsMin ?? null, durationMin: e.durationMin ?? null, durationMax: e.durationMax ?? e.durationMin ?? null,
            rpe: e.rpe ?? null, restSec: e.restSec ?? null,
            intent: testo(e.intent, LIMITI.testoBreve, `${w}: intent`, errors), loadCriterion: testo(e.loadCriterion, LIMITI.testoBreve, `${w}: loadCriterion`, errors),
            progression: testo(e.progression, LIMITI.testoBreve, `${w}: progression`, errors), note: testo(e.note, LIMITI.testoBreve, `${w}: note`, errors),
            rationale: erat, alternatives,
          });
        });
      }
      sedute.push({ id: uid('ses'), name: sname, order: i, weekdays, exercises: esercizi });
    });
  }
  if (errors.length) return { ok: false, tipo: 'plan', errors: errors.slice(0, 10), erroriTotali: errors.length };
  const proposta = { schemaVersion: SCHEMA_RISPOSTA, type: 'plan', name, goal, rationale, sessions: sedute, assumptions, uncertainties, missingData, warnings, changes };
  return { ok: true, tipo: 'plan', proposta, controlli: controlliApp(proposta, ctx), errors: [] };
}

// ---------------------------------------------------------------- controlli dell'app (non dell'AI)
// Segnalazioni di coerenza con i dati dell'utente: non bloccano, servono a decidere.
export function controlliApp(proposta, ctx = {}) {
  const out = [];
  const { profile = {}, esercizi = new Map() } = ctx;
  const giorni = new Set(proposta.sessions.flatMap((s) => s.weekdays));
  const disponibili = Number(profile.giorniSettimana);
  if (disponibili > 0 && giorni.size > disponibili) out.push({ livello: 'attenzione', testo: `La scheda usa ${giorni.size} giorni diversi, ma ne hai indicati ${disponibili} a settimana.` });
  if (disponibili > 0 && proposta.sessions.length > disponibili) out.push({ livello: 'attenzione', testo: `Ci sono ${proposta.sessions.length} sedute: più dei ${disponibili} giorni che hai indicato.` });
  const minuti = Number(profile.minutiSeduta);
  const attrezzi = Array.isArray(profile.attrezzatura) ? profile.attrezzatura : [];
  for (const s of proposta.sessions) {
    let plio = 0;
    const visti = new Set();
    let serie = 0;
    for (const pe of s.exercises) {
      const ex = esercizi.get(pe.exerciseId);
      serie += pe.sets;
      if (visti.has(pe.exerciseId)) out.push({ livello: 'info', testo: `«${s.name}»: ${ex?.name || pe.exerciseId} compare più volte.` });
      visti.add(pe.exerciseId);
      if (ex?.categoria === 'pliometria') plio += pe.sets * (pe.repsMax || 0);
      if (attrezzi.length && ex) {
        const manca = (ex.equipment || []).filter((q) => q !== 'corpo-libero' && !attrezzi.includes(q));
        // basta una delle attrezzature elencate dall'esercizio (sono alternative)
        const alternative = (ex.equipment || []).some((q) => q === 'corpo-libero' || attrezzi.includes(q));
        if (manca.length && !alternative) out.push({ livello: 'attenzione', testo: `«${s.name}»: ${ex.name} richiede attrezzatura che non hai indicato (${manca.map((q) => q).join(', ')}).` });
      }
    }
    if (plio > 40) out.push({ livello: 'attenzione', testo: `«${s.name}»: circa ${plio} contatti pliometrici. Le fonti suggeriscono di tenere basso il volume pliometrico per la qualità: valuta di ridurlo.` });
    if (minuti > 0 && serie > 0 && serie * 3.5 > minuti) out.push({ livello: 'info', testo: `«${s.name}»: ${serie} serie potrebbero superare i ${minuti} minuti che hai indicato (stima prudente di circa 3,5 minuti a serie, recuperi compresi).` });
  }
  if (!out.length) out.push({ livello: 'ok', testo: 'Nessuna incongruenza evidente con i dati del tuo profilo.' });
  return out;
}

// ---------------------------------------------------------------- confronto con la scheda attuale
const norm = (s) => String(s || '').trim().toLowerCase();
const descr = (pe, exMap) => describePlan(pe, exMap.get(pe.exerciseId)?.measure) + (pe.intent ? ` · ${pe.intent}` : '');
const uguali = (a, b) => ['sets', 'repsMin', 'repsMax', 'durationMin', 'durationMax', 'rpe', 'restSec'].every((k) => (a[k] ?? null) === (b[k] ?? null));

export function confrontaConAttuale(attuali, proposte, exMap = new Map()) {
  const nome = (id) => exMap.get(id)?.name || id;
  const out = [];
  const usate = new Set();
  const coppie = [];
  for (const p of proposte) {
    const i = attuali.findIndex((a, k) => !usate.has(k) && norm(a.name) === norm(p.name));
    if (i >= 0) { usate.add(i); coppie.push([attuali[i], p]); } else coppie.push([null, p]);
  }
  // sedute senza lo stesso nome: abbinate per posizione se avanzano
  const libere = attuali.map((a, k) => [a, k]).filter(([, k]) => !usate.has(k));
  for (const c of coppie) if (!c[0] && libere.length) { const [a, k] = libere.shift(); usate.add(k); c[0] = a; c.rinominata = true; }
  for (const [a, p] of coppie) {
    if (!a) { out.push({ stato: 'nuova', nome: p.name, giorni: { a: p.weekdays }, esercizi: p.exercises.map((e) => ({ stato: 'aggiunto', nome: nome(e.exerciseId), a: descr(e, exMap) })) }); continue; }
    const esercizi = [];
    const vecchi = new Map();
    for (const e of a.exercises) if (!vecchi.has(e.exerciseId)) vecchi.set(e.exerciseId, e);
    const visti = new Set();
    for (const e of p.exercises) {
      visti.add(e.exerciseId);
      const v = vecchi.get(e.exerciseId);
      if (!v) esercizi.push({ stato: 'aggiunto', nome: nome(e.exerciseId), a: descr(e, exMap) });
      else if (uguali(v, e)) esercizi.push({ stato: 'uguale', nome: nome(e.exerciseId), a: descr(e, exMap) });
      else esercizi.push({ stato: 'modificato', nome: nome(e.exerciseId), da: descr(v, exMap), a: descr(e, exMap) });
    }
    for (const [id, v] of vecchi) if (!visti.has(id)) esercizi.push({ stato: 'tolto', nome: nome(id), da: descr(v, exMap) });
    const gDa = [...(a.weekdays || [])].sort().join(',');
    const gA = [...(p.weekdays || [])].sort().join(',');
    const cambiata = esercizi.some((x) => x.stato !== 'uguale') || (gA && gDa !== gA) || norm(a.name) !== norm(p.name);
    out.push({ stato: cambiata ? 'modificata' : 'uguale', nome: p.name, da: a.name !== p.name ? a.name : undefined, giorni: { da: a.weekdays || [], a: p.weekdays || [] }, esercizi });
  }
  attuali.forEach((a, k) => { if (!usate.has(k)) out.push({ stato: 'rimossa', nome: a.name, esercizi: a.exercises.map((e) => ({ stato: 'tolto', nome: nome(e.exerciseId), da: descr(e, exMap) })) }); });
  const conta = (st) => out.reduce((t, s) => t + s.esercizi.filter((e) => e.stato === st).length, 0);
  return { sedute: out, riepilogo: { aggiunti: conta('aggiunto'), tolti: conta('tolto'), modificati: conta('modificato'), seduteNuove: out.filter((s) => s.stato === 'nuova').length, seduteRimosse: out.filter((s) => s.stato === 'rimossa').length } };
}

// Quando la proposta diventa una nuova versione, le sedute con lo stesso nome riprendono l'identità
// (e i giorni, se la proposta non li indica) di quelle della versione attuale: il calendario e la
// rotazione delle sedute non si azzerano.
export function sedutePerNuovaVersione(attuali, proposte) {
  return proposte.map((p) => {
    const a = attuali.find((x) => norm(x.name) === norm(p.name));
    if (!a) return p;
    return { ...p, id: a.id, weekdays: p.weekdays.length ? p.weekdays : a.weekdays || [] };
  });
}

