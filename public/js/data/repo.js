// Repository: l'unico punto che legge e scrive i dati. Ogni record ha ID stabile e timestamp.
// Lo storico non si cancella: schede e sedute si archiviano o si versionano.
import { uid, nowIso } from '../core/ids.js';
import { CATALOGO, mergeExercises } from '../core/catalog.js';
import { emptyProfile, diffProfile, PROFILE_KEYS } from '../core/profile.js';
import { buildBackup, validateBackup } from '../core/backup.js';

export const IMPOSTAZIONI_PREDEFINITE = {
  theme: 'scuro', // scuro | chiaro | auto
  weightStep: 2.5,
  effort: 'rpe', // rpe | rir
  lastBackupAt: null,
  backupReminderDays: 14,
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
      const program = { id: newId('prg'), name: name.trim(), goal: goal.trim(), createdAt: at, updatedAt: at, archived: false, isCurrent: false, activeVersionId: null };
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
      await backend.put('programs', {
        ...stripProgram(prog),
        name: (name ?? prog.name).trim(), goal: (goal ?? prog.goal).trim(), activeVersionId: version.id, updatedAt: at,
      });
      return version;
    },
    async setCurrentProgram(id) {
      const all = await backend.getAll('programs');
      for (const p of all) {
        const want = p.id === id;
        if (!!p.isCurrent !== want) await backend.put('programs', { ...p, isCurrent: want, updatedAt: now() });
      }
    },
    async archiveProgram(id, archived = true) {
      const p = await backend.get('programs', id);
      if (p) await backend.put('programs', { ...p, archived, isCurrent: archived ? false : p.isCurrent, updatedAt: now() });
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

    // ---- Backup
    async exportBackup() {
      return buildBackup(await backend.dump(), now());
    },
    async importBackup(obj) {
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

function stripProgram(p) {
  const { versions, active, ...rest } = p;
  return rest;
}
