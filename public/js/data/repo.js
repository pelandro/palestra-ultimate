// Repository: l'unico punto che legge e scrive i dati. Ogni record ha ID stabile e timestamp.
// Lo storico non si cancella: schede e sedute si archiviano o si versionano.
import { ritmoPersonale, notaRitmo } from '../core/ritmo.js';
import { uid, nowIso } from '../core/ids.js';
import { CATALOGO, mergeExercises } from '../core/catalog.js';
import { emptyProfile, diffProfile, PROFILE_KEYS, validaProfilo } from '../core/profile.js';
import { buildBackup, validateBackup, migrateBackup } from '../core/backup.js';
import { newEvent, normalizeEvent, validateEvent } from '../core/eventi.js';
import { newTestResult, validateTestResult, allTestTypes } from '../core/testAtletici.js';
import { emptyWorkout, finishWorkout, reopenedWorkout } from '../core/workout.js';
import { dateStr, addDays } from '../core/dates.js';
import { sedutePerNuovaVersione } from '../core/proposteAI.js';
import { conPreferito } from '../core/elenco.js';
import { unisciGiorno, giornoGarminValido, pianoRegistrazione } from '../core/garmin.js';
import { newRecovery, normalizeRecovery, validateRecovery, recoveryId } from '../core/recupero.js';
import { compattaScheda } from '../core/programs.js';
import { bloccoValido, chiusuraValida, dataChiusura, schedaConclusa, schedaRipresa } from '../core/blocco.js';
import { segnaChiuso } from '../core/suggerimenti.js';
import { segnaRifiuti, segnaDetto, dimentica } from '../core/memoria.js';
import { p as par } from '../core/parametri.js';
import { misuraVelocita, unisciVelocita, TIPO_VELOCITA } from '../core/velocita.js';

export const IMPOSTAZIONI_PREDEFINITE = {
  theme: 'scuro', // scuro | chiaro | auto
  weightStep: 2.5,
  barraKg: 20,
  campoInCalendario: false, // gli allenamenti di campo del profilo compaiono nel calendario come previsti (core/campo.js)
  campoDal: '', // da quando: i giorni precedenti non si riempiono
  campoPause: [], // periodi senza allenamenti di campo: [{ dal, al }]
  // ferme (0.70, core/fermo.js): periodi senza nessun allenamento, [{ id, dal, al, motivo }]; facoltativo, compare solo se usato
  dischiKg: [25, 20, 15, 10, 5, 2.5, 1.25],
  noteEsercizi: {},
  dueManubri: {}, // esercizi in cui l'utente scrive il peso di un manubrio e ne usa due (core/normalizza.js); assente = peso totale
  avvisoRecupero: false, // app nativa: notifica locale a fine recupero (si chiede il permesso la prima volta)
  backupAutomatico: false, // app nativa: copia dei dati una volta al giorno nella cartella «File» dell'app
  effort: 'rpe', // rpe | rir
  lastBackupAt: null,
  backupReminderDays: 14,
  restDefaultSec: 90, // recupero quando la scheda non lo indica
  restAuto: true, // il timer di recupero parte da solo dopo «Fatta»
  restSound: true,
  schermoAcceso: true, // durante la seduta il telefono non si blocca (dove il browser lo consente)
  // garminRegistraAuto (0.35.0): senza valore vale «acceso» (le attività dell'orologio riconosciute si aggiungono da sole); non sta tra i
  // predefiniti perché nel backup non compaia nulla che riguarda Garmin finché l'utente non lo usa
  comandiFissi: true, // in seduta i comandi della serie in corso stanno fissi in basso (predefinito dalla 0.47.0; prima `comandiInBasso`, spento)
  chiusuraAutomatica: null, // settimane di durata da dare da sole a ogni scheda che diventa attuale (null = spento), con chiusura alla fine
  dismissedHints: [], // suggerimenti chiusi dall'utente
  // rifiuti e preferenzeImparate (0.66, core/memoria.js): facoltativi, compaiono solo dal primo rifiuto
  preferiti: [], // ID degli esercizi con la stella (catalogo e selettore); i «recenti» si ricavano dalle sedute
  recoveryPrompt: true, // in «Oggi» propone il diario del recupero (facoltativo)
};

export function createRepo(backend, { now = nowIso, newId = uid } = {}) {
  const kvGet = async (id, fallback) => (await backend.get('kv', id)) || fallback;
  // Le operazioni che leggono e poi scrivono più record passano una alla volta (un doppio tocco non le duplica).
  let coda = Promise.resolve();
  const exclusive = (fn) => { const run = coda.then(fn); coda = run.then(() => {}, () => {}); return run; };
  // Scrittura atomica di più record (anche di archivi diversi).
  const batch = (ops) => (ops.length ? backend.batch(ops) : Promise.resolve());
  const put = (store, obj) => ({ store, put: obj });

  // Nuova versione di una scheda (o aggiornamento sul posto di una bozza mai usata) senza scrivere nulla: restituisce
  // la versione e la scheda aggiornate, da salvare insieme. Se la versione attiva è già stata usata in una seduta,
  // ne nasce una nuova e la vecchia resta.
  async function pianificaVersione(programId, { name, goal, sessions, note = '', origin = 'manuale', changeLog = null }) {
    const prog = await repo.getProgram(programId);
    if (!prog) throw new Error('Scheda non trovata');
    const at = now();
    const used = (await backend.getAll('workouts')).some((w) => w.source?.programId === programId && w.source?.versionId === prog.activeVersionId);
    let version;
    // le proposte dell'AI e le variazioni di progressione nascono sempre come versione nuova: quella precedente non si tocca
    if (used || ['ai', 'progressione', 'ripristino'].includes(origin)) {
      version = { id: newId('ver'), programId, number: Math.max(0, ...prog.versions.map((v) => v.number)) + 1, createdAt: at, note, origin, sessions, ...(changeLog?.length ? { changeLog } : {}) };
    } else {
      version = { ...prog.active, sessions, note: note || prog.active.note, updatedAt: at, ...(changeLog?.length ? { changeLog: [...(prog.active.changeLog || []), ...changeLog] } : {}) };
    }
    // Se la scheda attuale riceve per la prima volta dei giorni previsti, da oggi le sedute sono programmate.
    let planPeriods = prog.planPeriods || [];
    if (prog.isCurrent && !planPeriods.some((x) => !x.end) && sessions.some((x) => x.weekdays?.length)) planPeriods = [...planPeriods, { start: dateStr(), end: null }];
    const programRec = { ...stripProgram(prog), name: (name ?? prog.name).trim(), goal: (goal ?? prog.goal).trim(), activeVersionId: version.id, updatedAt: at, planPeriods };
    return { version, programRec };
  }

  const repo = {
    backend,

    // ---- Impostazioni
    async getSettings() {
      const d = await kvGet('settings', { id: 'settings' });
      return { ...IMPOSTAZIONI_PREDEFINITE, ...d, id: 'settings' };
    },
    // Stella sugli esercizi: un solo elenco di ID nelle impostazioni (backup compreso). Una alla volta, per non perdere due tocchi vicini.
    async setPreferito(exerciseId, attivo) {
      return exclusive(async () => {
        const cur = await this.getSettings();
        const preferiti = conPreferito(cur.preferiti, exerciseId, !!attivo);
        await backend.put('kv', { ...cur, preferiti, updatedAt: now() });
        return preferiti;
      });
    },
    async saveSettings(patch) {
      const cur = await this.getSettings();
      const next = { ...cur, ...patch, updatedAt: now() };
      await backend.put('kv', next);
      return next;
    },

    // ---- Profilo (con storico delle modifiche rilevanti)
    async getProfile() {
      const d = await kvGet('profile', null);
      return { ...emptyProfile(), ...(d?.fields || {}) };
    },
    // I dati del profilo si validano qui (nel core): un valore impossibile non viene mai salvato.
    // L'errore ha `errors`: una voce per ogni campo non valido.
    async saveProfile(fields) {
      const before = await this.getProfile();
      const merged = {};
      for (const k of PROFILE_KEYS) merged[k] = k in fields ? fields[k] : before[k];
      const check = validaProfilo(merged);
      if (!check.ok) {
        const e = new Error(Object.values(check.errors)[0]);
        e.errors = check.errors;
        throw e;
      }
      const after = check.fields;
      const changes = diffProfile(before, after);
      if (!changes.length) return { fields: after, changes };
      const at = now();
      await batch([put('kv', { id: 'profile', fields: after, updatedAt: at }), put('profileHistory', { id: newId('phist'), at, changes })]);
      return { fields: after, changes };
    },
    async profileHistory() {
      return (await backend.getAll('profileHistory')).sort((a, b) => b.at.localeCompare(a.at));
    },

    // ---- Esercizi: catalogo + esercizi personali + modifiche ai link video
    async listExercises({ withArchived = false } = {}) {
      const docs = await backend.getAll('exercises');
      const all = mergeExercises(CATALOGO, docs);
      return withArchived ? all : all.filter((e) => !e.archived);
    },
    async getExercise(id) {
      return (await this.listExercises({ withArchived: true })).find((e) => e.id === id) || null;
    },
    async saveCustomExercise(ex) {
      const at = now();
      const rec = { ...ex, custom: true, id: ex.id || newId('cx'), createdAt: ex.createdAt || at, updatedAt: at };
      await backend.put('exercises', rec);
      return rec;
    },
    // Modifiche a un esercizio del catalogo: solo link video, nota personale, archiviazione.
    async saveOverride(id, patch) {
      const cur = (await backend.get('exercises', id)) || { id, override: true, createdAt: now() };
      const rec = { ...cur, ...patch, override: true, updatedAt: now() };
      await backend.put('exercises', rec);
      return rec;
    },
    // Modifica parziale (link video, nota personale): sul catalogo come override, sugli esercizi propri sul posto.
    async patchExercise(id, patch) {
      const cur = await backend.get('exercises', id);
      if (cur?.custom) return backend.put('exercises', { ...cur, ...patch, updatedAt: now() });
      return this.saveOverride(id, patch);
    },
    async setArchived(id, archived) {
      const cur = await backend.get('exercises', id);
      if (cur?.custom) return backend.put('exercises', { ...cur, archived, updatedAt: now() });
      return this.saveOverride(id, { archived });
    },

    // ---- Schede e versioni
    async listPrograms({ withArchived = false } = {}) {
      const all = await backend.getAll('programs');
      return all.filter((p) => withArchived || !p.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async getProgram(id) {
      const p = await backend.get('programs', id);
      if (!p) return null;
      const versions = (await backend.getAll('programVersions')).filter((v) => v.programId === id).sort((a, b) => a.number - b.number);
      return { ...p, versions, active: versions.find((v) => v.id === p.activeVersionId) || versions[versions.length - 1] || null };
    },
    async createProgram(data) {
      const { program, version } = costruisciScheda(data, now, newId);
      await batch([put('programs', program), put('programVersions', version)]);
      return { program, version };
    },
    // Se la versione attiva è già stata usata in una seduta, ne nasce una nuova (la vecchia resta);
    // altrimenti si aggiorna sul posto, così le bozze non moltiplicano le versioni.
    saveProgramVersion(programId, data) {
      return exclusive(async () => {
        const { version, programRec } = await pianificaVersione(programId, data);
        await batch([put('programVersions', version), put('programs', programRec)]);
        return version;
      });
    },
    // «Annulla» subito dopo una modifica (0.64): la versione appena creata e mai usata sparisce e torna attiva quella di prima. Se nel
    // frattempo è stata usata in una seduta non si tocca (restituisce false): si torna indietro dalla Storia della scheda.
    annullaVersione(programId, versionId, precedenteId) {
      return exclusive(async () => {
        const prog = await this.getProgram(programId);
        const prima = prog?.versions.find((v) => v.id === precedenteId);
        if (!prima || prog.activeVersionId !== versionId || versionId === precedenteId) return false;
        if ((await backend.getAll('workouts')).some((w) => w.source?.versionId === versionId)) return false;
        await batch([{ store: 'programVersions', delete: versionId }, put('programs', { ...stripProgram(prog), activeVersionId: prima.id, updatedAt: now() })]);
        return true;
      });
    },
    // «Torna a questa versione»: una versione nuova uguale a quella scelta. Le altre restano, con le sedute svolte; le modifiche fatte
    // dopo quella versione non contano più nelle decisioni (interventiDi, core/contestoDecisione.js).
    ripristinaVersione(programId, versionId) {
      return exclusive(async () => {
        const prog = await this.getProgram(programId);
        const vecchia = prog?.versions.find((v) => v.id === versionId);
        if (!vecchia || prog.activeVersionId === versionId) return null;
        const { version, programRec } = await pianificaVersione(programId, { sessions: vecchia.sessions, note: vecchia.note || '', origin: 'ripristino' });
        const v = { ...version, ripristina: vecchia.number };
        await batch([put('programVersions', v), put('programs', programRec)]);
        return v;
      });
    },
    // Una nuova versione (e l'eventuale periodo di programmazione) senza scrivere: serve alle operazioni composte.
    async _pianificaVersione(programId, data) {
      return pianificaVersione(programId, data);
    },
    // Una sola scheda attuale, in un'unica scrittura: o cambiano tutte le schede coinvolte o nessuna.
    setCurrentProgram(id, today = dateStr()) {
      return exclusive(async () => {
        const all = await backend.getAll('programs');
        const { chiusuraAutomatica } = await repo.getSettings();
        await batch(impostaAttuale(all, id, today, now(), chiusuraAutomatica).map((p) => put('programs', p)));
      });
    },
    // Chiude la scheda attuale se la sua data di chiusura è passata (scelta dall'utente): non è più quella attuale e il periodo in
    // calendario finisce quel giorno. Non si archivia nulla e non si toccano versioni né sedute. Restituisce le schede chiuse.
    chiudiSchedeScadute(today = dateStr()) {
      return exclusive(async () => {
        const chiuse = (await backend.getAll('programs')).map((p) => schedaConclusa(p, today)).filter(Boolean).map((p) => ({ ...p, updatedAt: now() }));
        await batch(chiuse.map((p) => put('programs', p)));
        return chiuse;
      });
    },
    async listProgramsFull() {
      const [ps, vs] = await Promise.all([backend.getAll('programs'), backend.getAll('programVersions')]);
      const [ss, { ferme }] = await Promise.all([this.listSettimane(), this.getSettings()]);
      return ps.map((p) => { const settimane = ss.filter((x) => x.programId === p.id); return { ...p, versions: vs.filter((v) => v.programId === p.id).sort((a, b) => a.number - b.number), ...(settimane.length ? { settimane } : {}), ...(ferme?.length ? { ferme } : {}) }; });
    },
    // ---- settimane modificate (core/settimana.js): un record per scheda e settimana, sopra la scheda e mai dentro
    async listSettimane() { return (await backend.getAll('kv')).filter((x) => x.tipo === 'settimana'); },
    async getSettimana(id) { const x = await backend.get('kv', id); return x?.tipo === 'settimana' ? x : null; },
    async salvaSettimana({ programId, versionId, weekStart, dal, sostituite = [], sessions, cambi = [], scelte = {}, now: at = now() }) {
      if (!sessions?.length) throw new Error('Nessuna seduta nella settimana');
      const rec = { id: `settimana-${programId}-${weekStart}`, tipo: 'settimana', programId, versionId, weekStart, dal, sostituite, sessions, cambi, scelte, createdAt: at, updatedAt: at };
      await backend.put('kv', rec);
      return rec;
    },
    // Applica un foglio della settimana e restituisce come tornare esattamente a prima, anche a una settimana già modificata.
    async applicaFoglio({ now: at, ...foglio }) {
      const prima = await this.getSettimana(`settimana-${foglio.programId}-${foglio.weekStart}`);
      const rec = await this.salvaSettimana({ ...foglio, ...(at ? { now: at } : {}) });
      return { rec, annulla: () => (prima && !prima.annullata ? backend.put('kv', prima) : this.annullaSettimana(rec.id)) };
    },
    // Torna la scheda normale. Le sedute già svolte restano: hanno la propria prescrizione. `annullata` false = ripristina.
    async annullaSettimana(id, annullata = true) {
      const x = await this.getSettimana(id);
      if (!x) return null;
      const rec = { ...x, annullata, updatedAt: now() };
      await backend.put('kv', rec);
      return rec;
    },
    async archiveProgram(id, archived = true) {
      const p = await backend.get('programs', id);
      if (!p) return;
      const planPeriods = archived ? closePeriod(p.planPeriods || [], dateStr()) : p.planPeriods || [];
      await backend.put('programs', { ...p, archived, planPeriods, isCurrent: archived ? false : p.isCurrent, updatedAt: now() });
    },
    // Elimina una scheda ARCHIVIATA. Sedute, serie, carichi, record, test, eventi e recupero non si toccano (stanno in archivi
    // propri e la seduta contiene già la sua prescrizione). Della scheda resta solo la traccia minima (`compattaScheda`) che
    // tiene uguali calendario, costanza e volume previsto del passato. Restituisce l'originale per «Annulla» (`ripristinaEliminata`).
    eliminaScheda(id) {
      return exclusive(async () => {
        const p = await backend.get('programs', id);
        if (!p) throw new Error('Scheda non trovata');
        if (p.eliminata) return null;
        if (!p.archived || p.isCurrent) throw new Error('Si può eliminare solo una scheda archiviata');
        const versions = (await backend.getAll('programVersions')).filter((v) => v.programId === id);
        const t = compattaScheda(p, versions);
        t.program.eliminataIl = now();
        await batch([put('programs', t.program), ...t.versions.map((v) => put('programVersions', v))]);
        return { program: p, versions };
      });
    },
    ripristinaEliminata(originale) {
      return exclusive(async () => {
        if (!originale?.program) return;
        await batch([put('programs', { ...originale.program, updatedAt: now() }), ...originale.versions.map((v) => put('programVersions', v))]);
      });
    },
    async getVersion(id) { return backend.get('programVersions', id); },
    // Controlli della scheda ignorati con un motivo (core/qualitaProgramma.js): stanno sulla scheda, valgono per tutte le sue
    // versioni e si ripristinano. `motivo` null = ripristina. Non tocca versioni né sedute.
    ignoraControllo(programId, controlloId, motivo) {
      return exclusive(async () => {
        const prog = await backend.get('programs', programId);
        if (!prog) throw new Error('Scheda non trovata');
        const altri = (prog.controlliIgnorati || []).filter((x) => x.id !== controlloId);
        const testo = motivo == null ? null : String(motivo).trim();
        const controlliIgnorati = testo ? [...altri, { id: controlloId, motivo: testo, at: now() }] : altri;
        await backend.put('programs', { ...prog, controlliIgnorati });
        return controlliIgnorati;
      });
    },

    // Blocco della scheda (settimane, ultima settimana più leggera, inizio): solo un'indicazione dell'utente, sul record della scheda.
    // `blocco` null lo toglie. Non tocca versioni né sedute.
    // `chiusura` (0.52.0): `{ tipo: 'blocco' }` alla fine delle settimane, `{ tipo: 'data', data }`, null = nessuna; se manca resta com'era.
    impostaBlocco(programId, blocco, { chiusura, today = dateStr() } = {}) {
      return exclusive(async () => {
        const prog = await backend.get('programs', programId);
        if (!prog) throw new Error('Scheda non trovata');
        const { blocco: _vecchio, chiusura: primaChiusura, ...resto } = prog;
        if (blocco != null && !bloccoValido(blocco)) throw new Error('Durata del blocco non valida');
        const nuovo = blocco == null ? null : { settimane: Number(blocco.settimane), scarico: !!blocco.scarico, ...(blocco.inizio ? { inizio: String(blocco.inizio).slice(0, 10) } : {}) };
        let fine = chiusura === undefined ? primaChiusura : chiusura;
        if (chiusura && !chiusuraValida(chiusura)) throw new Error('Data di chiusura non valida');
        if (!nuovo && fine?.tipo === 'blocco') fine = null; // senza settimane non c'è una fine da calcolare
        const rec = { ...resto, ...(nuovo ? { blocco: nuovo } : {}), ...(fine ? { chiusura: fine.tipo === 'data' ? { tipo: 'data', data: fine.data } : { tipo: 'blocco' } } : {}), updatedAt: now() };
        // una scheda non si chiude nel passato: cambierebbe il calendario dei giorni già trascorsi
        const giorno = chiusura ? dataChiusura(rec) : null;
        if (giorno && giorno < today) throw new Error('La data di chiusura è già passata');
        await backend.put('programs', rec);
        return nuovo;
      });
    },

    // ---- Sedute
    async listWorkouts() {
      return (await backend.getAll('workouts')).sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt));
    },
    // quanto ci mette davvero la persona rispetto alla stima (core/ritmo.js): si ricalcola ogni volta, non si salva
    // `tempi` sono le opzioni di durataSeduta: con le stesse, la durata di una seduta è uguale in tutte le schermate.
    async tempi() {
      const [ws, es, s] = await Promise.all([this.listWorkouts(), this.listExercises({ withArchived: true }), this.getSettings()]);
      const personale = ritmoPersonale(ws, new Map(es.map((e) => [e.id, e])), { recuperoPredefinito: s.restDefaultSec });
      return { recuperoPredefinito: s.restDefaultSec, ritmo: personale.fattore, nota: notaRitmo(personale) };
    },
    async getWorkout(id) { return backend.get('workouts', id); },
    async saveWorkout(w) {
      const rec = { ...w, updatedAt: now() };
      await backend.put('workouts', rec);
      return rec;
    },
    async inProgress() {
      return (await this.listWorkouts()).find((w) => w.status === 'in_corso') || null;
    },
    // Una seduta prevista segnata come saltata o spostata diventa un record nello storico:
    // si può sempre annullare (stato «annullata») e la seduta prevista torna senza esito.
    async skipOccurrence(occ, reason = '') {
      const at = now();
      const w = { ...emptyWorkout({ date: occ.date, name: occ.sessionName, source: { programId: occ.programId, versionId: occ.versionId, sessionId: occ.sessionId, programName: occ.programName || '' } }, at), skipReason: reason.trim(), plannedDate: occ.planned || occ.date };
      return this.saveWorkout({ ...finishWorkout(w, 'saltata', at), durationMin: null, startedAt: at });
    },
    async moveOccurrence(occ, toDate) {
      const at = now();
      // lo spostamento parte sempre dal giorno previsto originale (anche se la seduta era già stata spostata)
      const orig = occ.planned || occ.movedFrom || occ.date;
      const w = { ...emptyWorkout({ date: orig, name: occ.sessionName, source: { programId: occ.programId, versionId: occ.versionId, sessionId: occ.sessionId, programName: occ.programName || '' } }, at), movedTo: toDate, plannedDate: orig };
      return this.saveWorkout({ ...finishWorkout(w, 'spostata', at), durationMin: null });
    },
    async cancelWorkout(id) {
      const w = await backend.get('workouts', id);
      if (!w || w.status === 'annullata') return w;
      // la seduta non era saltata: gli scambi fatti per quel salto (core/orizzonte.js) non servono più
      const salto = w.status === 'saltata' && w.source ? `${w.source.programId}|${w.source.sessionId}|${w.plannedDate || w.date}` : null;
      const foglio = salto ? (await this.listSettimane()).find((x) => !x.annullata && x.scelte?.salto === salto) : null;
      if (foglio) await backend.put('kv', foglio.scelte.precedente ? { ...foglio, ...foglio.scelte.precedente, updatedAt: now() } : { ...foglio, annullata: true, updatedAt: now() });
      return this.saveWorkout({ ...w, prevStatus: w.status, status: 'annullata', endedAt: w.endedAt || now() });
    },
    async restoreWorkout(id) {
      const w = await backend.get('workouts', id);
      if (!w || w.status !== 'annullata') return w;
      const back = w.prevStatus && w.prevStatus !== 'in_corso' ? w.prevStatus : (w.entries || []).some((e) => e.sets?.some((x) => x.done && !x.deletedAt)) ? 'parziale' : 'saltata';
      return this.saveWorkout({ ...w, status: back, prevStatus: null });
    },
    // Riaprire una seduta chiusa: mai due sedute in corso insieme.
    reopenWorkout(id) {
      return exclusive(async () => {
        const running = await this.inProgress();
        if (running && running.id !== id) throw new Error('C\'è già una seduta in corso');
        const w = await backend.get('workouts', id);
        if (!w || !['completata', 'parziale', 'saltata'].includes(w.status)) return w;
        return this.saveWorkout(reopenedWorkout(w, now()));
      });
    },
    // Cambia il giorno effettivo. Il giorno previsto (`plannedDate`) non cambia: se la seduta veniva da una scheda
    // e non lo ricordava ancora (sedute salvate dalle versioni precedenti), resta quello di prima della modifica.
    async setWorkoutDate(id, date) {
      const w = await backend.get('workouts', id);
      if (!w) return null;
      const plannedDate = w.plannedDate ?? (w.source?.sessionId && !['saltata', 'spostata'].includes(w.status) ? w.date : null);
      return this.saveWorkout({ ...w, date, plannedDate });
    },

    // ---- Attività sportive (tornei, partite, allenamenti di Ultimate…)
    async listEvents({ withDeleted = false } = {}) {
      const all = await backend.getAll('events');
      return all.filter((e) => withDeleted || !e.deletedAt).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    },
    async getEvent(id) { return backend.get('events', id); },
    async saveEvent(fields) {
      const at = now();
      const cur = fields.id ? await backend.get('events', fields.id) : null;
      const rec = normalizeEvent(cur ? { ...cur, ...fields, updatedAt: at } : newEvent(fields, at));
      const errors = validateEvent(rec);
      if (errors.length) { const e = new Error(errors[0]); e.errors = errors; throw e; }
      await backend.put('events', rec);
      return rec;
    },
    async deleteEvent(id) {
      const e = await backend.get('events', id);
      if (e) await backend.put('events', { ...e, deletedAt: now(), updatedAt: now() });
    },
    async restoreEvent(id) {
      const e = await backend.get('events', id);
      if (e) await backend.put('events', { ...e, deletedAt: null, updatedAt: now() });
    },

    // ---- Test atletici
    async testTypes() {
      const d = await kvGet('testTypes', { id: 'testTypes', items: [] });
      return allTestTypes(d.items);
    },
    async saveCustomTestType({ label, unit, better, dec = 1, sided = false }) {
      const d = await kvGet('testTypes', { id: 'testTypes', items: [] });
      const item = { id: newId('ct'), label: label.trim(), breve: label.trim(), unit: unit.trim(), better, dec, sided };
      await backend.put('kv', { ...d, items: [...d.items, item], updatedAt: now() });
      return item;
    },
    async listTests({ withDeleted = false } = {}) {
      const all = await backend.getAll('tests');
      return all.filter((t) => withDeleted || !t.deletedAt).sort((a, b) => b.date.localeCompare(a.date));
    },
    async saveTest(fields) {
      const at = now();
      const cur = fields.id ? await backend.get('tests', fields.id) : null;
      const rec = cur ? { ...cur, ...fields, updatedAt: at } : newTestResult(fields, at);
      const errors = validateTestResult(rec, await this.testTypes());
      if (errors.length) { const e = new Error(errors[0]); e.errors = errors; throw e; }
      await backend.put('tests', rec);
      return rec;
    },
    async deleteTest(id) {
      const t = await backend.get('tests', id);
      if (t) await backend.put('tests', { ...t, deletedAt: now(), updatedAt: now() });
    },
    async restoreTest(id) {
      const t = await backend.get('tests', id);
      if (t) await backend.put('tests', { ...t, deletedAt: null, updatedAt: now() });
    },

    // ---- Suggerimenti chiusi
    async dismissHint(id) {
      const s = await this.getSettings();
      const list = [...new Set([...(s.dismissedHints || []), segnaChiuso(id, dateStr())])].slice(-200);
      return this.saveSettings({ dismissedHints: list });
    },

    // ---- Preferenze imparate (core/memoria.js). In una scrittura sola: i cambi accettati cancellano i rifiuti di prima, quelli rifiutati si
    // contano, «Non mi piace» vale subito. Restituisce { nuove, annulla }: le preferenze nate adesso e come tornare a prima.
    async registraScelte({ accettate = [], rifiutate = [], nonPiace = null }) {
      return exclusive(async () => {
        const prima = await this.getSettings();
        const oggi = dateStr();
        const noti = new Set([...(prima.rifiuti || []), ...(prima.preferenzeImparate || [])].map((x) => x.k));
        let patch = accettate.some((k) => noti.has(k)) ? dimentica(prima, accettate) : {};
        const no = rifiutate.filter((k) => k && !accettate.includes(k));
        let nuove = [];
        if (no.length) { const r = segnaRifiuti({ ...prima, ...patch }, no, oggi); patch = { ...patch, ...r.patch }; nuove = r.nuove; }
        if (nonPiace) patch = { ...patch, ...(segnaDetto({ ...prima, ...patch }, nonPiace, oggi) || {}) };
        if (Object.keys(patch).length) await this.saveSettings(patch);
        return { nuove, annulla: () => this.saveSettings({ rifiuti: prima.rifiuti || [], preferenzeImparate: prima.preferenzeImparate || [] }) };
      });
    },
    async dimenticaPreferenze(chiavi) {
      return exclusive(async () => this.saveSettings(dimentica(await this.getSettings(), chiavi)));
    },

    // ---- Proposte di schede (Claude): archivio con stato, mai applicate da sole
    async listProposals({ withDeleted = false } = {}) {
      return (await backend.getAll('proposals')).filter((p) => withDeleted || !p.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async getProposal(id) { return backend.get('proposals', id); },
    // `meta`: cosa conteneva la richiesta (solo conteggi: i dati personali non si conservano)
    async createProposal({ proposal, controlli = [], meta = {} }) {
      const at = now();
      const rec = { id: newId('prop'), createdAt: at, updatedAt: at, status: 'in_revisione', proposal, controlli, meta, decidedAt: null, result: null, deletedAt: null };
      await backend.put('proposals', rec);
      return rec;
    },
    // Le sostituzioni fatte dall'utente prima di approvare (core/proposteAI.js, sostituisciInProposta). Una proposta già decisa non cambia più.
    modificaProposta(id, { proposal, originale, sostituzioni, controlli }) {
      return exclusive(async () => {
        const p = await backend.get('proposals', id);
        if (!p || p.status !== 'in_revisione' || p.deletedAt) return p;
        const rec = { ...p, proposal, originale, sostituzioni, controlli, updatedAt: now() };
        await backend.put('proposals', rec);
        return rec;
      });
    },
    async rejectProposal(id) {
      const p = await backend.get('proposals', id);
      if (!p || p.status === 'approvata') return p;
      const rec = { ...p, status: 'rifiutata', decidedAt: now(), updatedAt: now() };
      await backend.put('proposals', rec);
      return rec;
    },
    async reopenProposal(id) {
      const p = await backend.get('proposals', id);
      if (!p || p.status !== 'rifiutata') return p;
      const rec = { ...p, status: 'in_revisione', decidedAt: null, updatedAt: now() };
      await backend.put('proposals', rec);
      return rec;
    },
    async deleteProposal(id) {
      const p = await backend.get('proposals', id);
      if (p) await backend.put('proposals', { ...p, deletedAt: now(), updatedAt: now() });
    },
    async restoreProposal(id) {
      const p = await backend.get('proposals', id);
      if (p) await backend.put('proposals', { ...p, deletedAt: null, updatedAt: now() });
    },
    // Approvazione: SOLO qui la proposta diventa una scheda. modo 'versione' = nuova versione della scheda
    // indicata (le versioni e le sedute già registrate restano intatte); modo 'nuova' = scheda separata.
    // Tutto in un'unica scrittura (scheda, versione, scheda attuale e stato della proposta): un'interruzione non
    // lascia schede a metà. Ripetuta sulla stessa proposta non crea nulla di nuovo (restituisce il risultato già ottenuto).
    approveProposal(id, { modo, programId = null, impostaAttuale: attuale = false }) {
      return exclusive(async () => {
        const p = await backend.get('proposals', id);
        if (!p) throw new Error('Proposta non trovata');
        if (p.status === 'approvata' && p.result) {
          const program = await backend.get('programs', p.result.programId);
          const version = await backend.get('programVersions', p.result.versionId);
          if (program && version) return { proposal: p, program, version, giaApprovata: true };
        }
        if (p.status === 'approvata') throw new Error('La proposta non può essere approvata');
        const prop = p.proposal;
        const mie = p.sostituzioni?.length || 0;
        const note = `Proposta di Claude${mie ? ` (${mie} ${mie === 1 ? 'esercizio scelto' : 'esercizi scelti'} da te)` : ''}: ${prop.rationale.slice(0, 160)}`;
        const at = now();
        const ops = [];
        let program;
        let version;
        if (modo === 'versione') {
          const cur = await this.getProgram(programId);
          if (!cur) throw new Error('Scheda non trovata');
          const sessions = sedutePerNuovaVersione(cur.active.sessions, prop.sessions);
          const pian = await pianificaVersione(programId, { sessions, note, origin: 'ai' });
          version = pian.version; program = pian.programRec;
          ops.push(put('programVersions', version), put('programs', program));
        } else {
          ({ program, version } = costruisciScheda({ name: prop.name, goal: prop.goal, sessions: prop.sessions, origin: 'ai', note }, now, newId));
          const altre = (await backend.getAll('programs')).filter((x) => x.id !== program.id);
          const aggiornate = attuale ? impostaAttuale([...altre, program], program.id, dateStr(), at, (await repo.getSettings()).chiusuraAutomatica) : [];
          const nuova = aggiornate.find((x) => x.id === program.id);
          if (nuova) program = nuova;
          ops.push(put('programVersions', version), put('programs', program), ...aggiornate.filter((x) => x.id !== program.id).map((x) => put('programs', x)));
        }
        const rec = { ...p, status: 'approvata', decidedAt: at, updatedAt: at, result: { programId: program.id, versionId: version.id, versionNumber: version.number, modo } };
        ops.push(put('proposals', rec));
        await batch(ops);
        return { proposal: rec, program, version };
      });
    },

    // ---- Diario del recupero: un record al giorno (ID stabile), facoltativo, eliminazione recuperabile
    // ---- Dati dell'orologio (Garmin): un record per giorno in `kv` (`garmin-AAAA-MM-GG`). Riscaricare un giorno lo aggiorna, mai un duplicato:
    // un valore nuovo sostituisce il vecchio, un valore che manca non cancella quello già salvato. Una sola transazione.
    async saveGarminGiorni(giorni) {
      return exclusive(async () => {
        const validi = (giorni || []).filter(giornoGarminValido);
        const esistenti = new Map((await backend.getAll('kv')).filter((x) => x.tipo === 'garmin-giorno').map((x) => [x.id, x]));
        await batch(validi.map((g) => put('kv', unisciGiorno(esistenti.get(g.id), g))));
        return validi.length;
      });
    },
    // Registrazione automatica delle attività dell'orologio riconosciute (core/garmin.js pianoRegistrazione): crea le attività nuove e
    // collega le misure a quelle già nel calendario, in una transazione. Ripetibile senza doppioni (un'attività legata, anche eliminata,
    // non si riprende). Con `garminRegistraAuto` spento non fa nulla. Restituisce { creati: [eventi], collegati: [eventi] }.
    async registraDaOrologio({ today = dateStr(), scelta = null } = {}) {
      return exclusive(async () => {
        const impostazioni = await this.getSettings();
        if (impostazioni.garminRegistraAuto === false && !scelta) return { creati: [], collegati: [] };
        const giorni = (await backend.getAll('kv')).filter((x) => x.tipo === 'garmin-giorno');
        if (!giorni.length) return { creati: [], collegati: [] };
        const events = await backend.getAll('events');
        const at = now();
        const creati = []; const collegati = [];
        for (const a of pianoRegistrazione({ giorni, events, impostazioni, today, scelta })) {
          if (a.azione === 'da-abbinare') continue;
          const cur = a.azione === 'collega' ? events.find((e) => e.id === a.id) : null;
          const rec = cur ? normalizeEvent({ ...cur, ...a.campi, updatedAt: at }) : normalizeEvent(newEvent(a.evento, at));
          if (validateEvent(rec).length) continue; // un dato strano dell'orologio non blocca le altre
          (cur ? collegati : creati).push(rec);
        }
        await batch([...creati, ...collegati].map((e) => put('events', e)));
        return { creati, collegati };
      });
    },
    async listGarminGiorni() {
      return (await backend.getAll('kv')).filter((x) => x.tipo === 'garmin-giorno').sort((a, b) => a.date.localeCompare(b.date));
    },
    async deleteGarminGiorni() {
      return exclusive(async () => {
        const ids = (await backend.getAll('kv')).filter((x) => x.tipo === 'garmin-giorno').map((x) => x.id);
        await batch(ids.map((id) => ({ store: 'kv', delete: id })));
        return ids.length;
      });
    },
    // ---- Velocità del bilanciere (core/velocita.js): un record per ripresa in `kv` (`vel-<momento della ripresa>`), solo numeri. Restano anche se
    // il filmato si elimina dal telefono; rimisurare la stessa ripresa aggiorna il record. Restituisce quante ne ha scritte.
    async salvaVelocita(exerciseId, misure) {
      return exclusive(async () => {
        const at = now();
        const esistenti = new Map((await this.listVelocita({ withDeleted: true })).map((x) => [x.id, x]));
        const nuove = (misure || []).map((x) => misuraVelocita(x, exerciseId)).filter(Boolean).map((x) => unisciVelocita(esistenti.get(x.id), x, at)).filter(Boolean);
        await batch(nuove.map((x) => put('kv', x)));
        return nuove.length;
      });
    },
    async listVelocita({ exerciseId = null, withDeleted = false } = {}) {
      return (await backend.getAll('kv')).filter((x) => x.tipo === TIPO_VELOCITA && (withDeleted || !x.deletedAt) && (!exerciseId || x.exerciseId === exerciseId))
        .sort((a, b) => a.ripresa - b.ripresa);
    },
    // Una misura sbagliata si toglie e si può rimettere.
    async eliminaVelocita(id, eliminata = true) {
      return exclusive(async () => {
        const x = await backend.get('kv', id);
        if (x?.tipo !== TIPO_VELOCITA) return null;
        const rec = { ...x, deletedAt: eliminata ? now() : null, updatedAt: now() };
        await backend.put('kv', rec);
        return rec;
      });
    },
    async listRecovery({ withDeleted = false } = {}) {
      return (await backend.getAll('recovery')).filter((r) => withDeleted || !r.deletedAt).sort((a, b) => b.date.localeCompare(a.date));
    },
    async getRecovery(date) {
      const r = await backend.get('recovery', recoveryId(date));
      return r && !r.deletedAt ? r : null;
    },
    // Salva (o aggiorna) il giorno: i campi non indicati restano come sono.
    saveRecovery(fields) {
      return exclusive(async () => {
        const at = now();
        const cur = await backend.get('recovery', recoveryId(fields.date));
        const rec = cur ? normalizeRecovery({ ...cur, ...fields, id: cur.id, createdAt: cur.createdAt, updatedAt: at, deletedAt: null }) : newRecovery(fields, at);
        const errors = validateRecovery(rec);
        if (errors.length) { const e = new Error(errors[0]); e.errors = errors; throw e; }
        await backend.put('recovery', rec);
        return rec;
      });
    },
    async deleteRecovery(date) {
      const r = await backend.get('recovery', recoveryId(date));
      if (r) await backend.put('recovery', { ...r, deletedAt: now(), updatedAt: now() });
    },
    async restoreRecovery(date) {
      const r = await backend.get('recovery', recoveryId(date));
      if (r) await backend.put('recovery', { ...r, deletedAt: null, updatedAt: now() });
    },

    // ---- Backup
    async exportBackup() {
      return buildBackup(await backend.dump(), now());
    },
    async importBackup(raw) {
      const obj = migrateBackup(raw);
      const check = validateBackup(obj);
      if (!check.ok) return check;
      await backend.replaceAll(obj.data);
      return check;
    },
    async markBackupDone() {
      return this.saveSettings({ lastBackupAt: now() });
    },
    async hasData() {
      return (await backend.getAll('workouts')).length + (await backend.getAll('programs')).length > 0;
    },

    // Controllo di coerenza all'avvio: ripara senza perdere nulla (per esempio dopo un'interruzione a metà di una
    // vecchia operazione). Restituisce l'elenco delle riparazioni fatte.
    verificaIntegrita() {
      return exclusive(async () => {
        const fatte = [];
        const [programs, versions] = await Promise.all([backend.getAll('programs'), backend.getAll('programVersions')]);
        const ops = [];
        // una sola scheda attuale: resta quella aggiornata più di recente
        const attuali = programs.filter((p) => p.isCurrent && !p.archived);
        if (attuali.length > 1) {
          const tieni = [...attuali].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0];
          for (const upd of impostaAttuale(programs, tieni.id, dateStr())) ops.push(put('programs', upd));
          fatte.push(`schede attuali: ${attuali.length} → 1`);
        }
        // versione attiva mancante: l'ultima versione esistente
        for (const p of programs) {
          const vs = versions.filter((v) => v.programId === p.id).sort((a, b) => a.number - b.number);
          if (vs.length && !vs.some((v) => v.id === p.activeVersionId)) {
            const rec = ops.find((o) => o.put?.id === p.id)?.put || p;
            const nuovo = { ...rec, activeVersionId: vs[vs.length - 1].id, updatedAt: now() };
            const i = ops.findIndex((o) => o.put?.id === p.id);
            if (i >= 0) ops[i] = put('programs', nuovo); else ops.push(put('programs', nuovo));
            fatte.push(`scheda «${p.name}»: versione attiva ripristinata`);
          }
        }
        await batch(ops);
        return fatte;
      });
    },
  };
  return repo;
}

// Schede dopo aver reso attuale `id`: restituisce solo quelle da riscrivere. La scheda attuale ha un periodo
// aperto; le altre lo chiudono ieri. I periodi servono a calcolare le sedute previste nel passato.
export function impostaAttuale(programs, id, today, at = new Date().toISOString(), settimane = null) {
  const out = [];
  for (const p of programs) {
    const want = p.id === id;
    let periods = [...(p.planPeriods || [])];
    const open = periods.find((x) => !x.end);
    if (!want && open) periods = closePeriod(periods, today);
    if (want && !open) periods.push({ start: today, end: null });
    if (!!p.isCurrent !== want || JSON.stringify(periods) !== JSON.stringify(p.planPeriods || [])) {
      const rec = { ...stripProgram(p), isCurrent: want, planPeriods: periods, updatedAt: at };
      out.push(want && !p.isCurrent ? schedaRipresa(rec, today, settimane) : rec);
    }
  }
  return out;
}

// Scheda e prima versione, pronte da salvare insieme.
function costruisciScheda({ name, goal = '', sessions = [], origin = 'manuale', note = '' }, now, newId) {
  const at = now();
  const program = { id: newId('prg'), name: name.trim(), goal: (goal || '').trim(), createdAt: at, updatedAt: at, archived: false, isCurrent: false, activeVersionId: null, planPeriods: [] };
  const version = { id: newId('ver'), programId: program.id, number: 1, createdAt: at, note, origin, sessions };
  program.activeVersionId = version.id;
  return { program, version };
}

function closePeriod(periods, today) {
  const ieri = addDays(today, -1);
  return periods
    .map((x) => (x.end ? x : { ...x, end: ieri }))
    .filter((x) => x.start <= x.end);
}

function stripProgram(p) {
  const { versions, active, ...rest } = p;
  return rest;
}
