// Schede: elenco, dettaglio, modifica e importazione.
import { h, icon, badge, empty, topBar, toast, openSheet, askConfirm } from './kit.js';
import { replace } from './dom.js';
import { emptySession, newPrescription, describePlan, validateProgramDraft } from '../core/programs.js';
import { startFromProgram } from '../data/sessione.js';
import { pickExercise, showExercise } from './comuni.js';
import { formatDate } from '../core/dates.js';

export function schedeTabs(active) {
  return h('nav', { class: 'seg', 'aria-label': 'Sezioni' },
    h('a', { href: '#/schede', 'aria-current': String(active === 'schede') }, 'Schede'),
    h('a', { href: '#/esercizi', 'aria-current': String(active === 'esercizi') }, 'Esercizi'));
}

export async function list(ctx) {
  const { repo } = ctx;
  const all = await repo.listPrograms({ withArchived: true });
  const programs = all.filter((p) => !p.archived);
  const archived = all.filter((p) => p.archived);
  const current = programs.find((p) => p.isCurrent) || programs[0];
  const root = h('div', null, topBar('Schede'), schedeTabs('schede'));
  root.append(h('div', { class: 'row', style: 'margin-bottom:12px' },
    h('a', { class: 'btn primary grow', href: '#/schede/nuova' }, icon('piu'), 'Nuova'),
    h('a', { class: 'btn grow', href: '#/schede/importa' }, icon('carica'), 'Importa')));
  if (!programs.length) root.append(empty('schede', 'Nessuna scheda', 'Crea la tua prima scheda o importala da un file di testo. Puoi anche allenarti con una seduta libera dalla schermata Oggi.'));
  else {
    const rows = [];
    for (const p of programs) {
      const full = await repo.getProgram(p.id);
      rows.push(h('a', { class: 'item', href: `#/schede/${p.id}` },
        h('div', { class: 'grow' }, h('div', { class: 't' }, p.name), h('div', { class: 'muted small' }, `${full.active.sessions.length} sedute · versione ${full.active.number}`)),
        current?.id === p.id ? h('span', { class: 'badge in_corso' }, 'Attuale') : null, icon('avanti', 'chev')));
    }
    root.append(h('div', { class: 'list' }, rows));
  }
  if (archived.length) {
    root.append(h('div', { class: 'eyebrow' }, 'Archiviate'), h('div', { class: 'list' }, archived.map((p) => h('a', { class: 'item', href: `#/schede/${p.id}` }, h('div', { class: 'grow muted' }, p.name), icon('avanti', 'chev')))));
  }
  return root;
}

export async function detail(ctx, { id }) {
  const { repo, go } = ctx;
  const prog = await repo.getProgram(id);
  if (!prog) return h('div', null, topBar('Scheda non trovata', { back: '#/schede' }));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const v = prog.active;
  const root = h('div', null, topBar(prog.name, { back: '#/schede', sub: prog.goal || `Versione ${v.number}` }));
  const current = (await repo.listPrograms()).find((p) => p.isCurrent);
  const isCurrent = current?.id === prog.id;
  const row = h('div', { class: 'row wrap', style: 'margin-bottom:12px' });
  if (!prog.archived) {
    row.append(isCurrent ? h('span', { class: 'badge in_corso' }, 'Scheda attuale') : h('button', { class: 'btn small', onClick: async () => { await repo.setCurrentProgram(prog.id); toast('Impostata come scheda attuale'); ctx.render(); } }, 'Imposta come attuale'),
      h('a', { class: 'btn small ghost', href: `#/schede/${prog.id}/modifica` }, icon('matita'), 'Modifica'));
  } else row.append(badge('annullata'), h('button', { class: 'btn small', onClick: async () => { await repo.archiveProgram(prog.id, false); ctx.render(); } }, 'Ripristina'));
  root.append(row);
  if (v.note) root.append(h('div', { class: 'notice' }, v.note));
  for (const s of v.sessions) {
    root.append(h('div', { class: 'card' },
      h('div', { class: 'row' }, h('h2', { class: 'grow' }, s.name), !prog.archived ? h('button', { class: 'btn primary small', onClick: async () => { const w = await startFromProgram(repo, prog.id, v.id, s.id); go(`#/seduta/${w.id}`); } }, icon('play'), 'Inizia') : null),
      h('div', { class: 'stack', style: 'margin-top:10px' }, s.exercises.length ? s.exercises.map((pe) => {
        const ex = exMap.get(pe.exerciseId);
        return h('button', { class: 'row', style: 'justify-content:space-between;width:100%;background:none;border:0;padding:4px 0;text-align:left;cursor:pointer;color:inherit', onClick: () => ex && showExercise(ex) },
          h('span', { class: 'grow' }, ex?.name || pe.exerciseId), h('span', { class: 'muted small num' }, describePlan(pe, ex?.measure)));
      }) : h('p', { class: 'muted' }, 'Nessun esercizio.'))));
  }
  if (prog.versions.length > 1) {
    root.append(h('div', { class: 'eyebrow' }, 'Versioni precedenti'), h('div', { class: 'list' }, [...prog.versions].reverse().map((ver) => h('div', { class: 'item', style: 'cursor:default' }, h('div', { class: 'grow' }, h('div', { class: 't' }, `Versione ${ver.number}${ver.id === v.id ? ' (attiva)' : ''}`), h('div', { class: 'muted small' }, `${formatDate(ver.createdAt.slice(0, 10))} · ${ver.sessions.length} sedute · ${ver.origin}`))))),
      h('p', { class: 'muted small', style: 'margin-top:6px' }, 'Le sedute già registrate restano legate alla versione con cui sono state svolte.'));
  }
  if (!prog.archived) root.append(h('button', { class: 'btn danger block', style: 'margin-top:20px', onClick: async () => {
    if (!(await askConfirm({ title: 'Archiviare la scheda?', text: 'Non viene cancellata e lo storico delle sedute resta intatto. Potrai ripristinarla.', ok: 'Archivia' }))) return;
    await repo.archiveProgram(prog.id); go('#/schede');
  } }, 'Archivia scheda'));
  return root;
}

// ---- Modifica / creazione
export async function editor(ctx, params) {
  const { repo, go } = ctx;
  const id = params.id;
  const existing = id ? await repo.getProgram(id) : null;
  if (id && !existing) return h('div', null, topBar('Scheda non trovata', { back: '#/schede' }));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const draft = existing
    ? { name: existing.name, goal: existing.goal, sessions: JSON.parse(JSON.stringify(existing.active.sessions)) }
    : { name: '', goal: '', sessions: [emptySession(0, 'Seduta A')] };
  let dirty = false;
  const touch = () => { dirty = true; };

  const sessionsBox = h('div');
  const name = h('input', { type: 'text', value: draft.name, placeholder: 'Per esempio: Blocco di forza', 'aria-label': 'Nome della scheda', onInput: (e) => { draft.name = e.target.value; touch(); } });
  const goal = h('input', { type: 'text', value: draft.goal, placeholder: 'Obiettivo (facoltativo)', 'aria-label': 'Obiettivo', onInput: (e) => { draft.goal = e.target.value; touch(); } });

  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; touch(); draw(); };

  function draw() {
    draft.sessions.forEach((s, i) => { s.order = i; });
    replace(sessionsBox, ...draft.sessions.map((s, si) => h('div', { class: 'card' },
      h('div', { class: 'row' },
        h('div', { class: 'grow' }, h('input', { type: 'text', value: s.name, 'aria-label': `Nome seduta ${si + 1}`, onInput: (e) => { s.name = e.target.value; touch(); } })),
        h('button', { class: 'iconbtn', 'aria-label': 'Sposta seduta su', onClick: () => move(draft.sessions, si, -1) }, icon('su')),
        h('button', { class: 'iconbtn', 'aria-label': 'Sposta seduta giù', onClick: () => move(draft.sessions, si, 1) }, icon('giu')),
        h('button', { class: 'iconbtn', 'aria-label': 'Elimina seduta', onClick: async () => {
          if (s.exercises.length && !(await askConfirm({ title: `Eliminare «${s.name}»?`, text: 'Le sedute già registrate non cambiano.', ok: 'Elimina', danger: true }))) return;
          draft.sessions.splice(si, 1); touch(); draw();
        } }, icon('cestino'))),
      h('div', { class: 'list', style: 'margin-top:10px' }, s.exercises.map((pe, ei) => {
        const ex = exMap.get(pe.exerciseId);
        return h('div', { class: 'item', style: 'cursor:default;padding:8px 8px 8px 16px' },
          h('button', { class: 'grow', style: 'background:none;border:0;text-align:left;color:inherit;cursor:pointer;padding:6px 0', 'aria-label': `Modifica ${ex?.name}`, onClick: () => editPrescription(pe, ex, draw) },
            h('div', { class: 't' }, ex?.name || pe.exerciseId), h('div', { class: 'muted small num' }, describePlan(pe, ex?.measure))),
          h('button', { class: 'iconbtn', style: 'width:38px;height:38px', 'aria-label': 'Sposta su', onClick: () => move(s.exercises, ei, -1) }, icon('su')),
          h('button', { class: 'iconbtn', style: 'width:38px;height:38px', 'aria-label': 'Sposta giù', onClick: () => move(s.exercises, ei, 1) }, icon('giu')),
          h('button', { class: 'iconbtn', style: 'width:38px;height:38px', 'aria-label': `Togli ${ex?.name}`, onClick: () => { s.exercises.splice(ei, 1); touch(); draw(); } }, icon('chiudi')));
      })),
      h('button', { class: 'btn block', style: 'margin-top:10px', onClick: async () => {
        const ex = await pickExercise(repo, { title: `Aggiungi a «${s.name}»` });
        if (!ex) return;
        exMap.set(ex.id, ex);
        const pe = newPrescription(ex);
        s.exercises.push(pe); touch(); draw();
        editPrescription(pe, ex, draw);
      } }, icon('piu'), 'Aggiungi esercizio'))),
      h('button', { class: 'btn ghost block', style: 'margin-top:10px', onClick: () => { draft.sessions.push(emptySession(draft.sessions.length, `Seduta ${String.fromCharCode(65 + draft.sessions.length)}`)); touch(); draw(); } }, icon('piu'), 'Aggiungi seduta'));
  }

  function editPrescription(pe, ex, redraw) {
    const time = ex?.measure === 'time' || ex?.measure === 'kg_time';
    openSheet((close) => {
      const num = (label, key, opts = {}) => {
        const input = h('input', { type: 'text', inputmode: 'numeric', value: pe[key] ?? '', 'aria-label': label, placeholder: opts.ph || '', onInput: (e) => { const v = parseInt(e.target.value, 10); pe[key] = Number.isFinite(v) ? v : null; touch(); } });
        return h('label', { class: 'field grow' }, h('span', null, label), input);
      };
      const txt = (label, key, ph = '', area = false) => h('label', { class: 'field' }, h('span', null, label),
        h(area ? 'textarea' : 'input', { type: 'text', value: pe[key] || '', placeholder: ph, onInput: (e) => { pe[key] = e.target.value; touch(); } }, area ? pe[key] || '' : null));
      const alts = h('div', { class: 'tags' });
      const drawAlts = () => replace(alts, ...pe.alternatives.map((a, i) => h('button', { class: 'chip', onClick: () => { pe.alternatives.splice(i, 1); touch(); drawAlts(); }, 'aria-label': `Togli alternativa ${exMap.get(a)?.name}` }, `${exMap.get(a)?.name || a} ✕`)));
      drawAlts();
      const rpeSel = h('select', { 'aria-label': 'RPE obiettivo', onChange: (e) => { pe.rpe = e.target.value ? Number(e.target.value) : null; touch(); } }, h('option', { value: '' }, 'Nessuno'), [6, 7, 8, 9, 10].map((v) => h('option', { value: String(v), selected: pe.rpe === v }, String(v))));
      return h('div', null, h('h2', null, ex?.name || 'Esercizio'),
        h('div', { class: 'row' }, num('Serie', 'sets')),
        time ? h('div', { class: 'row' }, num('Durata min (s)', 'durationMin'), num('Durata max (s)', 'durationMax'))
          : h('div', { class: 'row' }, num('Rip. min', 'repsMin'), num('Rip. max', 'repsMax')),
        h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', null, 'RPE obiettivo'), rpeSel), num('Recupero (s)', 'restSec')),
        txt('Intento / esecuzione', 'intent', 'Per esempio: concentrica esplosiva'),
        txt('Come scegliere il carico', 'loadCriterion', 'Per esempio: peso con cui restano 2–3 ripetizioni in riserva'),
        txt('Progressione', 'progression', 'Quando e come aumentare o ridurre', true),
        txt('Perché questo esercizio', 'rationale', 'Capacità allenata'),
        txt('Note tecniche', 'note', '', true),
        h('div', { class: 'eyebrow' }, 'Alternative'), alts,
        h('button', { class: 'btn ghost small', style: 'margin-top:8px', onClick: async () => {
          const a = await pickExercise(repo, { title: 'Aggiungi alternativa', prefer: ex?.equivalents || [], exclude: [pe.exerciseId, ...pe.alternatives] });
          if (a) { exMap.set(a.id, a); pe.alternatives.push(a.id); touch(); drawAlts(); }
        } }, icon('piu'), 'Aggiungi alternativa'),
        h('button', { class: 'btn primary block', style: 'margin-top:16px', onClick: () => { if (!(pe.sets >= 1)) pe.sets = 1; close(); redraw(); } }, 'Fatto'));
    });
  }

  async function save() {
    if (!draft.name.trim()) { toast('Dai un nome alla scheda'); name.focus(); return; }
    if (!draft.sessions.some((s) => s.exercises.length)) { toast('Aggiungi almeno un esercizio'); return; }
    draft.sessions = draft.sessions.filter((s) => s.exercises.length || draft.sessions.length === 1);
    try {
      if (existing) {
        const ver = await repo.saveProgramVersion(existing.id, { name: draft.name, goal: draft.goal, sessions: draft.sessions });
        toast(ver.number > existing.active.number ? `Salvata come versione ${ver.number}` : 'Scheda salvata');
        dirty = false; go(`#/schede/${existing.id}`);
      } else {
        const { program } = await repo.createProgram({ name: draft.name, goal: draft.goal, sessions: draft.sessions });
        if (!(await repo.listPrograms()).some((p) => p.isCurrent)) await repo.setCurrentProgram(program.id);
        toast('Scheda creata'); dirty = false; go(`#/schede/${program.id}`);
      }
    } catch (e) { console.error(e); toast('Non riesco a salvare: riprova'); }
  }

  const back = async () => {
    if (dirty && !(await askConfirm({ title: 'Uscire senza salvare?', text: 'Le modifiche a questa scheda andranno perse.', ok: 'Esci', cancel: 'Resta', danger: true }))) return;
    location.hash = existing ? `#/schede/${existing.id}` : '#/schede';
  };
  const root = h('div', null,
    topBar(existing ? 'Modifica scheda' : 'Nuova scheda', { back }),
    h('label', { class: 'field' }, h('span', null, 'Nome'), name),
    h('label', { class: 'field' }, h('span', null, 'Obiettivo'), goal),
    existing ? h('p', { class: 'muted small', style: 'margin:-6px 0 12px' }, 'Se la versione attuale è già stata usata in una seduta, il salvataggio crea una nuova versione: le sedute passate non cambiano.') : null,
    sessionsBox,
    h('button', { class: 'btn primary big block', style: 'margin-top:16px', onClick: save }, 'Salva scheda'));
  draw();
  return root;
}

// ---- Importazione di una scheda da testo JSON
const ESEMPIO = {
  name: 'Esempio di formato',
  goal: 'Esempio: non è una scheda consigliata',
  sessions: [{ name: 'Seduta A', exercises: [
    { exerciseId: 'goblet_squat', sets: 3, repsMin: 6, repsMax: 8, rpe: 7, restSec: 120, rationale: 'Forza di base degli arti inferiori' },
    { exerciseId: 'side_plank', sets: 2, durationMin: 20, durationMax: 30, note: 'Per lato' },
  ] }],
};

export async function importa(ctx) {
  const { repo, go } = ctx;
  const known = new Set((await repo.listExercises({ withArchived: true })).map((e) => e.id));
  let result = null;
  const ta = h('textarea', { style: 'min-height:200px;font-family:ui-monospace,Menlo,monospace;font-size:14px', placeholder: 'Incolla qui il testo JSON della scheda', 'aria-label': 'Testo della scheda', spellcheck: 'false' });
  const out = h('div', { style: 'margin-top:12px' });
  const check = () => {
    result = null;
    let raw = ta.value.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    if (!raw) { replace(out, h('div', { class: 'notice' }, 'Incolla prima il testo della scheda.')); return; }
    let obj;
    try { obj = JSON.parse(raw); } catch { replace(out, h('div', { class: 'notice danger' }, 'Il testo non è un JSON valido. Controlla di averlo copiato per intero.')); return; }
    const r = validateProgramDraft(obj, known);
    if (!r.ok) { replace(out, h('div', { class: 'notice danger' }, h('b', null, 'Non posso importarla:'), h('ul', { style: 'margin:6px 0 0;padding-left:18px' }, r.errors.map((e) => h('li', null, e))))); return; }
    result = r.program;
    const nEx = r.program.sessions.reduce((t, s) => t + s.exercises.length, 0);
    replace(out, h('div', { class: 'card' }, h('h2', null, r.program.name), h('p', { class: 'muted' }, `${r.program.sessions.length} sedute · ${nEx} esercizi`),
      h('p', { class: 'muted small', style: 'margin-top:6px' }, 'Verrà aggiunta come nuova scheda, senza modificare quelle esistenti.')),
      h('button', { class: 'btn primary big block', style: 'margin-top:12px', onClick: async () => {
        const { program } = await repo.createProgram({ ...result, origin: 'importata' });
        toast('Scheda importata'); go(`#/schede/${program.id}`);
      } }, 'Importa come nuova scheda'));
  };
  return h('div', null, topBar('Importa scheda', { back: '#/schede' }),
    h('p', { class: 'muted', style: 'margin-bottom:12px' }, 'Incolla il testo di una scheda nel formato dell\'app. Viene controllato prima di essere importato e non sostituisce mai le schede esistenti.'),
    ta,
    h('div', { class: 'row', style: 'margin-top:10px' },
      h('button', { class: 'btn primary grow', onClick: check }, 'Controlla'),
      h('button', { class: 'btn ghost grow', onClick: () => { ta.value = JSON.stringify(ESEMPIO, null, 2); check(); } }, 'Mostra esempio')),
    out);
}
