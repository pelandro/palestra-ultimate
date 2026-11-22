// Schermata «Oggi»: riprendi la seduta, avvia la prossima, oppure comincia da zero.
import { h, icon, badge, empty, topBar, toast } from './kit.js';
import { formatDate, dateStr, daysBetween } from '../core/dates.js';
import { nextSessionIndex, describePlan } from '../core/programs.js';
import { startFromProgram, startFree } from '../data/sessione.js';
import { workoutSummary } from '../core/calc.js';

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export async function backupNotices(ctx, hasData) {
  const { app, repo } = ctx;
  const out = [];
  if (app.warn) out.push(h('div', { class: 'notice danger' }, app.warn));
  if (hasData) {
    const s = await repo.getSettings();
    const days = s.lastBackupAt ? daysBetween(s.lastBackupAt.slice(0, 10), dateStr()) : null;
    if (days === null || days >= s.backupReminderDays) {
      out.push(h('a', { class: 'notice', style: 'display:block;color:inherit;text-decoration:none', href: '#/profilo/backup' },
        days === null ? 'Non hai ancora fatto un backup. I dati sono solo su questo telefono: ' : `Ultimo backup ${days} giorni fa. `, h('b', null, 'Esporta ora →')));
    }
    if (!isInstalled() && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      out.push(h('div', { class: 'notice' }, 'Su iPhone, per non rischiare di perdere i dati, aggiungi l\'app alla schermata Home (Condividi → Aggiungi a Home).'));
    }
  }
  return out;
}

export async function view(ctx) {
  const { repo, go } = ctx;
  const [programs, workouts] = await Promise.all([repo.listPrograms(), repo.listWorkouts()]);
  const current = programs.find((p) => p.isCurrent) || programs[0] || null;
  const running = workouts.find((w) => w.status === 'in_corso') || null;
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const nameOf = (pe) => exMap.get(pe.exerciseId)?.name || pe.exerciseId;
  const root = h('div', null, topBar('Oggi', { sub: formatDate(dateStr(), { weekday: true }) }));
  (await backupNotices(ctx, workouts.length + programs.length > 0)).forEach((n) => root.append(n));

  const start = async (programId, versionId, sessionId) => {
    try {
      const w = await startFromProgram(repo, programId, versionId, sessionId);
      go(`#/seduta/${w.id}`);
    } catch (e) { toast('Non riesco ad avviare la seduta'); console.error(e); }
  };

  if (running) {
    const sum = workoutSummary(running);
    root.append(h('a', { class: 'card hero', href: `#/seduta/${running.id}`, style: 'display:block;color:inherit;text-decoration:none;border-color:var(--accent)' },
      h('div', { class: 'row' }, badge('in_corso'), h('span', { class: 'muted small' }, formatDate(running.date))),
      h('h2', { style: 'margin-top:8px' }, running.name),
      h('p', { class: 'muted' }, `${sum.sets} serie svolte${sum.planned ? ` su ${sum.planned}` : ''}`),
      h('div', { class: 'btn primary block', style: 'margin-top:12px' }, icon('play'), 'Riprendi seduta')));
  }

  if (current) {
    const prog = await repo.getProgram(current.id);
    const version = prog.active;
    const idx = nextSessionIndex(version, workouts, prog.id);
    const next = version.sessions[idx];
    if (next && !running) {
      root.append(h('div', { class: 'eyebrow' }, 'Prossima seduta'),
        h('div', { class: 'card hero' },
          h('div', { class: 'muted small' }, prog.name),
          h('h2', { style: 'margin:2px 0 8px' }, next.name),
          h('div', { class: 'stack' }, next.exercises.slice(0, 6).map((pe) => h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', null, nameOf(pe)), h('span', { class: 'muted small num' }, describePlan(pe, exMap.get(pe.exerciseId)?.measure))))),
          next.exercises.length > 6 ? h('p', { class: 'muted small', style: 'margin-top:6px' }, `e altri ${next.exercises.length - 6}…`) : null,
          h('button', { class: 'btn primary big block', style: 'margin-top:14px', onClick: () => start(prog.id, version.id, next.id) }, icon('play'), 'Inizia seduta')));
      const others = version.sessions.filter((s) => s.id !== next.id);
      if (others.length) {
        root.append(h('div', { class: 'eyebrow' }, 'Altre sedute della scheda'), h('div', { class: 'list' }, others.map((s) =>
          h('button', { class: 'item', onClick: () => start(prog.id, version.id, s.id) }, h('div', { class: 'grow' }, h('div', { class: 't' }, s.name), h('div', { class: 'muted small' }, `${s.exercises.length} esercizi`)), icon('play', 'chev')))));
      }
    }
  }

  if (!programs.length && !running) {
    root.append(empty('schede', 'Comincia da qui', 'Non c\'è ancora nessuna scheda. Puoi crearne una, importarne una oppure registrare subito una seduta libera.',
      h('a', { class: 'btn primary block', href: '#/schede/nuova' }, icon('piu'), 'Crea una scheda'),
      h('a', { class: 'btn block', href: '#/schede/importa' }, icon('carica'), 'Importa una scheda'),
      h('button', { class: 'btn ghost block', onClick: async () => { const w = await startFree(repo); go(`#/seduta/${w.id}`); } }, 'Seduta libera')));
  } else if (!running) {
    root.append(h('button', { class: 'btn ghost block', style: 'margin-top:12px', onClick: async () => { const w = await startFree(repo); go(`#/seduta/${w.id}`); } }, 'Seduta libera (senza scheda)'));
  }

  const recent = workouts.filter((w) => w.status !== 'in_corso').slice(0, 3);
  if (recent.length) {
    root.append(h('div', { class: 'eyebrow' }, 'Ultime sedute'), h('div', { class: 'list' }, recent.map((w) => {
      const s = workoutSummary(w);
      return h('a', { class: 'item', href: `#/seduta/${w.id}` }, h('div', { class: 'grow' }, h('div', { class: 't' }, w.name), h('div', { class: 'muted small' }, `${formatDate(w.date)} · ${s.sets} serie`)), badge(w.status));
    })), h('a', { class: 'btn ghost block', style: 'margin-top:10px', href: '#/progressi/storico' }, 'Tutto lo storico'));
  }
  return root;
}
