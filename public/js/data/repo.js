// Repository: l'unico punto che legge e scrive i dati. Ogni record ha ID stabile e timestamp.
// Lo storico non si cancella: schede e sedute si archiviano o si versionano.
import { uid, nowIso } from '../core/ids.js';
import { CATALOGO, mergeExercises } from '../core/catalog.js';
import { emptyProfile, diffProfile, PROFILE_KEYS } from '../core/profile.js';
import { buildBackup, validateBackup, migrateBackup } from '../core/backup.js';
import { newEvent, normalizeEvent, validateEvent } from '../core/eventi.js';
import { newTestResult, validateTestResult, allTestTypes } from '../core/testAtletici.js';
import { emptyWorkout, finishWorkout } from '../core/workout.js';
import { dateStr, addDays } from '../core/dates.js';
import { sedutePerNuovaVersione } from '../core/proposteAI.js';

export const IMPOSTAZIONI_PREDEFINITE = {
  theme: 'scuro', // scuro | chiaro | auto
  weightStep: 2.5,
  effort: 'rpe', // rpe | rir
  lastBackupAt: null,
  backupReminderDays: 14,
  restDefaultSec: 90, // recupero quando la scheda non lo indica
  restAuto: true, // il timer di recupero parte da solo dopo «Fatta»
  restSound: true,
  dismissedHints: [], // suggerimenti chiusi dall'utente
};

export function createRepo(backend, { now = nowIso, newId = uid } = {}) {
  const kvGet = async (id, fallback) => (await backend.get('kv', id)) || fallback;

  return {
    backend,

    // ---- Impostazioni
    async getSettings() {
      const d = await kvGet('settings', { id: 'settings' });
      return { ...IMPOSTAZIONI_PREDEFINITE, ...d, id: 'settings' };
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
    async saveProfile(fields) {
      const before = await this.getProfile();
      const after = {};
      for (const k of PROFILE_KEYS) after[k] = fields[k] ?? before[k];
      const changes = diffProfile(before, after);
      if (!changes.length) return { fields: after, changes };
      const at = now();
      await backend.put('kv', { id: 'profile', fields: after, updatedAt: at });
      await backend.put('profileHistory', { id: newId('phist'), at, changes });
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
    async createProgram({ name, goal = '', sessions = [], origin = 'manuale', note = '' }) {
      const at = now();
      const program = { id: newId('prg'), name: name.trim(), goal: goal.trim(), createdAt: at, updatedAt: at, archived: false, isCurrent: false, activeVersionId: null, planPeriods: [] };
      const version = { id: newId('ver'), programId: program.id, number: 1, createdAt: at, note, origin, sessions };
      program.activeVersionId = version.id;
      await backend.put('programs', program);
      await backend.put('programVersions', version);
      return { program, version };
    },
    // Se la versione attiva è già stata usata in una seduta, ne nasce una nuova (la vecchia resta);
    // altrimenti si aggiorna sul posto, così le bozze non moltiplicano le versioni.
    async saveProgramVersion(programId, { name, goal, sessions, note = '', origin = 'manuale' }) {
      const prog = await this.getProgram(programId);
      if (!prog) throw new Error('Scheda non trovata');
      const at = now();
      const used = (await backend.getAll('workouts')).some((w) => w.source?.programId === programId && w.source?.versionId === prog.activeVersionId);
      let version;
      if (used || origin === 'ai') {
        version = { id: newId('ver'), programId, number: Math.max(...prog.versions.map((v) => v.number)) + 1, createdAt: at, note, origin, sessions };
      } else {
        version = { ...prog.active, sessions, note: note || prog.active.note, updatedAt: at };
      }
      await backend.put('programVersions', version);
      // Se la scheda attuale riceve per la prima volta dei giorni previsti, da oggi le sedute sono programmate.
      let planPeriods = prog.planPeriods || [];
      if (prog.isCurrent && !planPeriods.some((x) => !x.end) && sessions.some((x) => x.weekdays?.length)) planPeriods = [...planPeriods, { start: dateStr(), end: null }];
      await backend.put('programs', {
        ...stripProgram(prog),
        name: (name ?? prog.name).trim(), goal: (goal ?? prog.goal).trim(), activeVersionId: version.id, updatedAt: at, planPeriods,
      });
      return version;
    },
    // La scheda attuale ha un periodo aperto; cambiando scheda il periodo della precedente si chiude
    // ieri. I periodi servono a calcolare le sedute previste nel passato senza riscrivere la storia.
    async setCurrentProgram(id, today = dateStr()) {
      const all = await backend.getAll('programs');
      for (const p of all) {
        const want = p.id === id;
        let periods = [...(p.planPeriods || [])];
        const open = periods.find((x) => !x.end);
        if (!want && open) periods = closePeriod(periods, today);
        if (want && !open) periods.push({ start: today, end: null });
        if (!!p.isCurrent !== want || JSON.stringify(periods) !== JSON.stringify(p.planPeriods || [])) {
          await backend.put('programs', { ...p, isCurrent: want, planPeriods: periods, updatedAt: now() });
        }
      }
    },
    async listProgramsFull() {
      const [ps, vs] = await Promise.all([backend.getAll('programs'), backend.getAll('programVersions')]);
      return ps.map((p) => ({ ...p, versions: vs.filter((v) => v.programId === p.id).sort((a, b) => a.number - b.number) }));
    },
    async archiveProgram(id, archived = true) {
      const p = await backend.get('programs', id);
      if (!p) return;
      const planPeriods = archived ? closePeriod(p.planPeriods || [], dateStr()) : p.planPeriods || [];
      await backend.put('programs', { ...p, archived, planPeriods, isCurrent: archived ? false : p.isCurrent, updatedAt: now() });
    },
    async getVersion(id) { return backend.get('programVersions', id); },

    // ---- Sedute
    async listWorkouts() {
      return (await backend.getAll('workouts')).sort((a, b) => (b.date + b.startedAt).localeCompare(a.date + a.startedAt));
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
      return this.saveWorkout({ ...w, prevStatus: w.status, status: 'annullata', endedAt: w.endedAt || now() });
    },
    async restoreWorkout(id) {
      const w = await backend.get('workouts', id);
      if (!w || w.status !== 'annullata') return w;
      const back = w.prevStatus && w.prevStatus !== 'in_corso' ? w.prevStatus : (w.entries || []).some((e) => e.sets?.some((x) => x.done && !x.deletedAt)) ? 'parziale' : 'saltata';
      return this.saveWorkout({ ...w, status: back, prevStatus: null });
    },
    // Riaprire una seduta chiusa: mai due sedute in corso insieme.
    async reopenWorkout(id) {
      const running = await this.inProgress();
      if (running && running.id !== id) throw new Error('C\'è già una seduta in corso');
      const w = await backend.get('workouts', id);
      if (!w || !['completata', 'parziale', 'saltata'].includes(w.status)) return w;
      return this.saveWorkout({ ...w, prevStatus: w.status, status: 'in_corso', endedAt: null, resumedAt: now() });
    },
    async setWorkoutDate(id, date) {
      const w = await backend.get('workouts', id);
      return w ? this.saveWorkout({ ...w, date }) : null;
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
      const list = [...new Set([...(s.dismissedHints || []), id])].slice(-200);
      return this.saveSettings({ dismissedHints: list });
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
    async approveProposal(id, { modo, programId = null, impostaAttuale = false }) {
      const p = await backend.get('proposals', id);
      if (!p || p.status === 'approvata') throw new Error('La proposta non può essere approvata');
      const prop = p.proposal;
      let program;
      let version;
      if (modo === 'versione') {
        const cur = await this.getProgram(programId);
        if (!cur) throw new Error('Scheda non trovata');
        const sessions = sedutePerNuovaVersione(cur.active.sessions, prop.sessions);
        version = await this.saveProgramVersion(programId, { sessions, note: `Proposta di Claude: ${prop.rationale.slice(0, 160)}`, origin: 'ai' });
        program = await backend.get('programs', programId);
      } else {
        ({ program, version } = await this.createProgram({ name: prop.name, goal: prop.goal, sessions: prop.sessions, origin: 'ai', note: `Proposta di Claude: ${prop.rationale.slice(0, 160)}` }));
        if (impostaAttuale) await this.setCurrentProgram(program.id);
      }
      const rec = { ...p, status: 'approvata', decidedAt: now(), updatedAt: now(), result: { programId: program.id, versionId: version.id, versionNumber: version.number, modo } };
      await backend.put('proposals', rec);
      return { proposal: rec, program, version };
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
  };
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
