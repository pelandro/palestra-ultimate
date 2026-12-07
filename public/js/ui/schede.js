// Schede: elenco, dettaglio, modifica (con giorni della settimana) e importazione.
import { h, icon, badge, empty, page, section, list, cell, navButton, segLinks, toast, openSheet, sheetBar, askConfirm, groupH, groupF, tile, switchEl, cardHead } from './kit.js';
import { replace } from './dom.js';
import { emptySession, describePlan, erroreCampiPrescrizione, validateProgramDraft } from '../core/programs.js';
import { startFromProgram } from '../data/sessione.js';
import { showExercise, conControlloSeduta, CAT_ICON, undoToast } from './comuni.js';
import { resocontoPrimaDelCambio } from './resoconto.js';
import { pickExercise } from './elencoEsercizi.js';
import { preferitiPerSostituzione } from '../core/alternative.js';
import { prescrizioneConsigliata } from '../core/prescrizione.js';
import { formatDate, GIORNI_BREVI, GIORNI_NOMI } from '../core/dates.js';
import { sezioniScheda } from './programmazione.js';
import { controlliProgramma } from '../core/qualitaProgramma.js';
import { elencoControlli } from './controlli.js';
import { ruoloDi } from '../core/catalog.js';
import { compatibili, normalizza } from '../core/superset.js';
import { flip } from './movimento.js';
import { RUOLI, RUOLI_CONTINUI } from '../core/catalogoNucleo.js';

export const schedeTabs = (active) => segLinks([['#/schede', 'Schede', active === 'schede'], ['#/esercizi', 'Esercizi', active === 'esercizi']]);
const giorniTesto = (wd) => (wd?.length ? [...wd].sort().map((d) => GIORNI_NOMI[d - 1].slice(0, 3)).join(', ') : '');

export async function list_(ctx) {
  const { repo } = ctx;
  const all = await repo.listProgramsFull();
  const programs = all.filter((p) => !p.archived);
  const archived = all.filter((p) => p.archived && !p.eliminata);
  const root = page({ title: 'Allenamento', actions: [navButton('piu', { href: '#/schede/nuova', label: 'Nuova scheda' })] }, schedeTabs('schede'));
  const daRivedere = (await repo.listProposals()).filter((x) => x.status === 'in_revisione').length;
  // modi per creare una scheda (oltre al «+», che apre l'editor vuoto): prima la scheda attuale, che si usa ogni giorno
  const nuove = (titolo) => section(titolo, {}, list(
    cell({ icon: 'lampadina', tint: 't-ultimate', tileLg: true, title: 'Chiedi una scheda a Claude', bold: true, sub: daRivedere ? `${daRivedere} ${daRivedere === 1 ? 'proposta da rivedere' : 'proposte da rivedere'}` : 'Una proposta basata sui tuoi dati, che approvi tu', href: '#/schede/claude' }),
    cell({ icon: 'regola', tint: 't-gym', tileLg: true, title: 'Crea con la guida', bold: true, sub: 'Cinque passi, una bozza da modificare: senza AI', href: '#/schede/guidata' }),
    cell({ icon: 'carica', tint: 't-gray', tileLg: true, title: 'Importa una scheda', bold: true, sub: 'Incolla il testo di una scheda', href: '#/schede/importa' })));
  if (daRivedere && programs.length) root.append(nuove('Nuova scheda')); // una proposta da rivedere è la cosa da fare ora
  if (!programs.length) {
    root.append(nuove(null));
    root.append(empty('schede', 'Nessuna scheda', 'Creala a mano o con uno dei modi qui sopra. Puoi anche allenarti con una seduta libera da Oggi.',
      h('a', { class: 'btn primary block', href: '#/schede/nuova' }, icon('piu'), 'Crea una scheda')));
  } else {
    const cur = programs.find((p) => p.isCurrent);
    const row = (p) => {
      const v = p.versions.find((x) => x.id === p.activeVersionId) || p.versions[p.versions.length - 1];
      const days = [...new Set(v.sessions.flatMap((s) => s.weekdays || []))];
      return cell({ icon: 'schede', tint: p.id === cur?.id ? 't-accent' : 't-gym', tileLg: true, title: p.name, bold: true,
        sub: [`${v.sessions.length} ${v.sessions.length === 1 ? 'seduta' : 'sedute'}`, days.length ? giorniTesto(days) : 'giorni non scelti', `versione ${v.number}`].join(' · '),
        href: `#/schede/${p.id}`, right: p.id === cur?.id ? h('span', { class: 'tag', style: 'color:var(--accent-text);background:var(--accent-soft)' }, 'Attuale') : null });
    };
    if (cur) root.append(section('Scheda attuale', {}, list(row(cur))));
    const others = programs.filter((p) => p.id !== cur?.id);
    if (others.length) root.append(section(cur ? 'Altre schede' : 'Le tue schede', {}, list(...others.map(row))));
    if (!daRivedere) root.append(nuove('Nuova scheda'));
  }
  if (archived.length) root.append(groupH('Archiviate'), list(...archived.map((p) => cell({ title: p.name, sub: 'Archiviata', href: `#/schede/${p.id}` }))));
  return root;
}
export { list_ as list };

const ORIGINI = { manuale: 'creata a mano', ai: 'proposta di Claude', importata: 'importata', progressione: 'variazione motivata' };

// Il registro del perché di ogni variazione applicata a una versione (che cosa, da cosa a cosa, quando e per quale motivo).
function mostraVariazioni(ver) {
  openSheet((close) => h('div', null, sheetBar(`Versione ${ver.number}`, { onDone: close, doneLabel: 'Chiudi' }),
    list(...ver.changeLog.map((c) => cell({ title: c.tipo === 'serie' ? `Serie: ${c.da} → ${c.a}` : `${c.da} → ${c.a}`, sub: `${formatDate(c.at.slice(0, 10))} · ${c.motivo}`, chevron: false }))),
    h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'La versione precedente e le sedute già svolte non sono state toccate.')), { label: 'Variazioni della versione' });
}

export async function detail(ctx, { id }) {
  const { repo, go } = ctx;
  const prog = await repo.getProgram(id);
  if (!prog || prog.eliminata) return page({ title: 'Scheda', back: { href: '#/schede', label: 'Schede' } }, empty('info', 'Scheda non trovata', 'Forse è stata eliminata.'));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const v = prog.active;
  const isCurrent = !!prog.isCurrent;
  const open = (prog.planPeriods || []).find((p) => !p.end);
  const root = page({ title: prog.name, sub: prog.goal || `Versione ${v.number}`, back: { href: '#/schede', label: 'Schede' }, actions: prog.archived ? [] : [navButton('Modifica', { href: `#/schede/${prog.id}/modifica` })] });

  if (prog.archived) root.append(h('div', { class: 'notice warn' }, icon('archivio'), h('div', { class: 'grow' }, 'Scheda archiviata. Lo storico delle sedute resta intatto.'), h('button', { class: 'btn sm gray', onClick: async () => { await repo.archiveProgram(prog.id, false); ctx.render(); } }, 'Ripristina')));
  else if (isCurrent) {
    const anyDays = v.sessions.some((s) => s.weekdays?.length);
    root.append(h('div', { class: 'card' }, cardHead('spunta', 'Scheda attuale', { tint: 't-gym' }),
      h('p', { class: 'small' }, anyDays ? (open ? `Le sedute sono in programma nel calendario dal ${formatDate(open.start)}.` : 'Le sedute compaiono nel calendario nei giorni scelti.') : 'Scegli i giorni delle sedute (Modifica) per vederle nel calendario e misurare la costanza.')));
  } else {
    root.append(h('div', { class: 'card' }, h('p', { class: 'small' }, 'Impostandola come attuale, le sue sedute diventano quelle proposte in Oggi e nel calendario. Le sedute previste della scheda precedente restano nella storia fino a ieri.'),
      h('button', { class: 'btn primary block mt-3', onClick: async () => {
        // cambiando scheda si vede com'è andata quella che si lascia (e si può ancora annullare)
        const attuale = (await repo.listProgramsFull()).find((x) => x.isCurrent && !x.archived && x.id !== prog.id);
        if (attuale && (await resocontoPrimaDelCambio(ctx, attuale, prog)) !== 'cambia') return;
        await repo.setCurrentProgram(prog.id); toast('Impostata come scheda attuale'); ctx.render();
      } }, 'Imposta come attuale')));
  }
  if (v.note) root.append(h('div', { class: 'notice info mt-3' }, icon('info'), h('div', null, v.note)));
  if ((await repo.listWorkouts()).some((w) => w.source?.programId === prog.id && w.status !== 'annullata')) root.append(h('div', { class: 'sec' }, list(cell({ icon: 'tendenza', tint: 't-gym', title: 'Com\'è andata', sub: 'Sedute, volume, carichi, test e recupero di questa scheda', href: `#/schede/${prog.id}/resoconto` }))));

  for (const s of v.sessions) {
    root.append(section(s.name, { action: !prog.archived ? h('button', { onClick: () => conControlloSeduta(ctx, async () => { const w = await startFromProgram(repo, prog.id, v.id, s.id); go(`#/seduta/${w.id}`); }) }, 'Inizia') : null },
      s.weekdays?.length ? h('p', { class: 'foot', style: 'margin:calc(-1 * var(--sp-1)) var(--sp-1) var(--sp-2)' }, `Giorni: ${s.weekdays.slice().sort().map((d) => GIORNI_NOMI[d - 1]).join(', ')}`) : null,
      list(...(s.exercises.length ? s.exercises.map((pe) => {
        const ex = exMap.get(pe.exerciseId);
        return cell({ icon: CAT_ICON[ex?.categoria] || 'schede', tint: 't-gym', title: ex?.name || pe.exerciseId, sub: [describePlan(pe, ex?.measure), pe.intent].filter(Boolean).join(' · '), onClick: () => ex && showExercise(ex) });
      }) : [cell({ title: 'Nessun esercizio' })]))));
  }
  if (!prog.archived) root.append(...(await sezioniScheda(ctx, prog, v, exMap)));
  if (prog.versions.length > 1) {
    root.append(section('Versioni', {}, list(...[...prog.versions].reverse().map((ver) => cell({ title: `Versione ${ver.number}${ver.id === v.id ? ' · attiva' : ''}`, sub: `${formatDate(ver.createdAt.slice(0, 10))} · ${ver.sessions.length} sedute · ${ORIGINI[ver.origin] || ver.origin}${ver.changeLog?.length ? ` · ${ver.changeLog.length === 1 ? '1 variazione motivata' : `${ver.changeLog.length} variazioni motivate`}` : ''}`, onClick: ver.changeLog?.length ? () => mostraVariazioni(ver) : undefined }))),
      groupF('Le sedute già registrate restano legate alla versione con cui sono state svolte.')));
  }
  if (prog.archived) root.append(h('div', { class: 'sec' }, list(cell({ title: 'Elimina scheda', cls: 'danger', chevron: false, onClick: async () => {
    if (!(await askConfirm({ title: `Eliminare «${prog.name}»?`, text: 'Le sedute svolte, i carichi, i record, i test e i progressi restano com\'erano. Si elimina la scheda con le sue note e motivazioni. Resta solo una traccia minima (giorni e serie previste) perché calendario, costanza e volume delle settimane passate non cambino. Subito dopo potrai annullare; poi non si recupera più (salvo un backup).', ok: 'Elimina', danger: true }))) return;
    const originale = await repo.eliminaScheda(prog.id);
    go('#/schede');
    if (originale) undoToast('Scheda eliminata', async () => { await repo.ripristinaEliminata(originale); ctx.render(); });
  } }))));
  if (!prog.archived) root.append(h('div', { class: 'sec' }, list(cell({ title: 'Archivia scheda', cls: 'danger', chevron: false, onClick: async () => {
    if (!(await askConfirm({ title: 'Archiviare la scheda?', text: 'Non viene cancellata e lo storico resta intatto. Le sedute previste si fermano a ieri. Potrai ripristinarla.', ok: 'Archivia', danger: true }))) return;
    await repo.archiveProgram(prog.id); go('#/schede');
  } }))));
  return root;
}

// ---- Modifica / creazione
// Bozza dalla creazione guidata (ui/guidata.js): l'editor la prende una volta sola, come scheda nuova non ancora salvata.
let bozzaGuidata = null;
export function apriBozza(bozza) { bozzaGuidata = bozza; }

export async function editor(ctx, params) {
  const { repo, go } = ctx;
  const id = params.id;
  const existing = id ? await repo.getProgram(id) : null;
  if (id && !existing) return page({ title: 'Scheda', back: { href: '#/schede', label: 'Schede' } }, empty('info', 'Scheda non trovata', ''));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const guidata = !existing ? bozzaGuidata : null;
  bozzaGuidata = null;
  const draft = existing
    ? { name: existing.name, goal: existing.goal, sessions: JSON.parse(JSON.stringify(existing.active.sessions)) }
    : guidata ? JSON.parse(JSON.stringify(guidata.draft)) : { name: '', goal: '', sessions: [emptySession(0, 'Seduta A')] };
  let dirty = !!guidata;
  const touch = () => { dirty = true; };
  const profiloEditor = await repo.getProfile();
  // perché la prescrizione proposta ha quei numeri (solo per gli esercizi aggiunti ora: non si salva nella scheda)
  const perche = new Map(Object.entries(guidata?.perche || {}));

  const sessionsBox = h('div');
  const name = h('input', { type: 'text', value: draft.name, placeholder: 'Per esempio: Blocco di forza', 'aria-label': 'Nome della scheda', onInput: (e) => { draft.name = e.target.value; touch(); } });
  const goal = h('input', { type: 'text', value: draft.goal, placeholder: 'Obiettivo (facoltativo)', 'aria-label': 'Obiettivo', onInput: (e) => { draft.goal = e.target.value; touch(); } });
  // spostando un esercizio o una seduta gli elementi scivolano al loro posto (si vede che cosa si è mosso)
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; flip(sessionsBox, () => { [arr[i], arr[j]] = [arr[j], arr[i]]; touch(); draw(); }); };

  // Un superset vale solo tra due esercizi compatibili e vicini: dopo ogni spostamento, aggiunta, rimozione o cambio di recupero si ricontrolla.
  function ricontrollaSuperset() {
    const sciolti = [];
    for (const s of draft.sessions) {
      const n = normalizza(s.exercises, exMap);
      if (n.rimossi.length) { s.exercises = n.exercises; sciolti.push(...n.rimossi.map((r) => `${exMap.get(r.exerciseId)?.name || r.exerciseId}: ${r.motivo}`)); }
    }
    if (sciolti.length) { touch(); toast(`Superset sciolto. ${sciolti[0]}`, { duration: 5200 }); }
  }

  function draw() {
    draft.sessions.forEach((s, i) => { s.order = i; s.weekdays = s.weekdays || []; });
    ricontrollaSuperset();
    replace(sessionsBox, ...draft.sessions.map((s, si) => h('div', { class: 'card mt-3', 'data-flip': `s-${s.id}` },
      h('div', { class: 'row' },
        h('input', { type: 'text', class: 'grow fw-7', value: s.name, style: 'background:var(--surface-2)', 'aria-label': `Nome seduta ${si + 1}`, onInput: (e) => { s.name = e.target.value; touch(); } }),
        h('button', { class: 'iconbtn sm', 'aria-label': 'Sposta seduta su', disabled: si === 0, onClick: () => move(draft.sessions, si, -1) }, icon('su')),
        h('button', { class: 'iconbtn sm', 'aria-label': 'Sposta seduta giù', disabled: si === draft.sessions.length - 1, onClick: () => move(draft.sessions, si, 1) }, icon('giu')),
        h('button', { class: 'iconbtn sm', 'aria-label': 'Elimina seduta', onClick: async () => {
          if (s.exercises.length && !(await askConfirm({ title: `Eliminare «${s.name}»?`, text: 'Le sedute già registrate non cambiano.', ok: 'Elimina', danger: true }))) return;
          draft.sessions.splice(si, 1); touch(); draw();
        } }, icon('cestino'))),
      h('div', { class: 'flabel mt-4' }, 'Giorni della settimana'),
      h('div', { class: 'daypick', role: 'group', 'aria-label': `Giorni di ${s.name}` }, GIORNI_BREVI.map((g, gi) => {
        const wd = gi + 1;
        return h('button', { 'aria-pressed': String(s.weekdays.includes(wd)), 'aria-label': GIORNI_NOMI[gi], onClick: () => { s.weekdays = s.weekdays.includes(wd) ? s.weekdays.filter((x) => x !== wd) : [...s.weekdays, wd].sort(); touch(); draw(); } }, g);
      })),
      h('div', { class: 'list', style: 'margin:var(--sp-3) calc(-1 * var(--sp-4)) 0;border-radius:0;border-top:0.5px solid var(--sep);background:transparent' }, s.exercises.map((pe, ei) => {
        const ex = exMap.get(pe.exerciseId);
        return h('div', { class: 'cell pr-2', 'data-flip': `e-${pe.id}` },
          h('button', { class: 'grow', style: 'background:none;border:0;text-align:left;color:inherit;padding:var(--sp-1) 0;min-height:44px', 'aria-label': `Modifica ${ex?.name}`, onClick: () => editPrescription(pe, ex, draw) },
            h('div', { class: 't' }, ex?.name || pe.exerciseId), h('div', { class: 's num' }, describePlan(pe, ex?.measure))),
          // comandi di riga neutri (grigi): l'accento resta per l'azione principale della pagina; togliere si annulla dall'avviso
          h('button', { class: 'iconbtn sm ghost neutro', 'aria-label': 'Sposta su', disabled: ei === 0, onClick: () => move(s.exercises, ei, -1) }, icon('su')),
          h('button', { class: 'iconbtn sm ghost neutro', 'aria-label': 'Sposta giù', disabled: ei === s.exercises.length - 1, onClick: () => move(s.exercises, ei, 1) }, icon('giu')),
          h('button', { class: 'iconbtn sm ghost neutro', 'aria-label': `Togli ${ex?.name}`, onClick: () => {
            const [tolto] = s.exercises.splice(ei, 1); touch(); draw();
            undoToast(`${ex?.name || 'Esercizio'} tolto`, () => { s.exercises.splice(Math.min(ei, s.exercises.length), 0, tolto); touch(); draw(); });
          } }, icon('chiudi')));
      })),
      h('button', { class: 'btn sm plain mt-2 pl-0', onClick: async () => {
        const ex = await pickExercise(repo, { title: `Aggiungi a «${s.name}»` });
        if (!ex) return;
        exMap.set(ex.id, ex);
        // prescrizione nel contesto del profilo (esperienza, fase, priorità): una proposta con il suo perché, sempre modificabile
        const consigliata = prescrizioneConsigliata(ex, { profilo: profiloEditor });
        const pe = consigliata.pe;
        perche.set(pe.id, consigliata);
        s.exercises.push(pe); touch(); draw();
        editPrescription(pe, ex, draw);
      } }, icon('piu'), 'Aggiungi esercizio'))),
    h('button', { class: 'btn gray block mt-3', onClick: () => { draft.sessions.push(emptySession(draft.sessions.length, `Seduta ${String.fromCharCode(65 + draft.sessions.length)}`)); touch(); draw(); } }, icon('piu'), 'Aggiungi seduta'));
  }

  // «Superset con l'esercizio sopra»: l'interruttore c'è solo se la coppia è sensata; altrimenti si dice perché no.
  function supersetCampo(pe) {
    const sess = draft.sessions.find((x) => x.exercises.includes(pe));
    const i = sess ? sess.exercises.indexOf(pe) : -1;
    if (i < 0) return null;
    const prev = sess.exercises[i - 1];
    const exPrev = prev && exMap.get(prev.exerciseId);
    if (!prev) return h('p', { class: 'foot', style: 'margin:var(--sp-2) 0' }, 'Superset: si può abbinare a un esercizio che lo precede nella seduta.');
    const c = prev.abbinato ? { ok: false, motivo: 'Un superset è di due esercizi: quello sopra è già in coppia con il suo precedente.' } : compatibili(exPrev, prev, exMap.get(pe.exerciseId), pe);
    if (!c.ok && !pe.abbinato) return h('p', { class: 'foot', style: 'margin:var(--sp-2) 0' }, `Superset con ${exPrev?.name || 'l\'esercizio sopra'}: non consigliato. ${c.motivo}`);
    return h('div', { style: 'margin:var(--sp-2) 0' },
      h('div', { class: 'row between' }, h('span', null, `Superset con ${exPrev?.name || 'l\'esercizio sopra'}`), switchEl(!!pe.abbinato, (v) => { if (v) pe.abbinato = true; else delete pe.abbinato; touch(); }, 'Superset con l\'esercizio sopra')),
      h('p', { class: 'foot', style: 'margin:var(--sp-1) 0 0' }, c.ok ? 'Le serie si alternano: una dell\'uno, una dell\'altro, e un solo recupero a fine giro (il più lungo dei due). Il recupero scelto qui conta per il giro.' : `Non più valido: ${c.motivo} Verrà sciolto.`));
  }

  // «Perché questi numeri»: le ragioni della proposta, con la provenienza di ciascuna, e gli avvisi
  function perchePrescrizione(c) {
    return h('details', { class: 'chart-data' },
      h('summary', null, `Perché questi numeri (${c.affidabilita === 'documento' ? 'base dai documenti' : 'base orientativa'})`),
      h('ul', { class: 'foot', style: 'margin:var(--sp-2) 0 0;padding-left:var(--sp-4)' }, c.motivi.map((m) => h('li', null, `${m.testo} `, h('span', { class: 'fs-cap' }, `[${m.fonte}]`)))),
      c.avvisi.length ? h('div', { class: 'notice warn mt-2' }, icon('attenzione'), h('div', null, c.avvisi.map((a) => a.testo).join(' '))) : null,
      h('p', { class: 'foot mt-2' }, 'È una proposta di partenza: cambia pure i valori.'));
  }

  const prescrizioniSalvate = new Map((existing?.active.sessions || []).flatMap((s) => s.exercises.map((pe) => [pe.id, pe])));

  function errorePrescrizione(pe, ex) {
    const precedente = prescrizioniSalvate.get(pe.id);
    const campi = ['sets', 'repsMin', 'repsMax', 'durationMin', 'durationMax', 'restSec'];
    if (precedente && campi.every((k) => pe[k] === precedente[k])) return null;
    return erroreCampiPrescrizione(pe, ex?.measure === 'time' || ex?.measure === 'kg_time');
  }

  function editPrescription(pe, ex, redraw) {
    const time = ex?.measure === 'time' || ex?.measure === 'kg_time';
    openSheet((close) => {
      const num = (label, key) => h('label', { class: 'field grow' }, h('span', null, label), h('input', { type: 'text', inputmode: 'numeric', value: pe[key] ?? '', onInput: (e) => { const testo = e.target.value.trim(); pe[key] = testo ? Number(testo) : null; touch(); } }));
      const txt = (label, key, ph = '', area = false) => h('label', { class: 'field' }, h('span', null, label), h(area ? 'textarea' : 'input', { type: 'text', value: pe[key] || '', placeholder: ph, onInput: (e) => { pe[key] = e.target.value; touch(); } }, area ? pe[key] || '' : null));
      const alts = h('div', { class: 'tags' });
      const drawAlts = () => replace(alts, ...pe.alternatives.map((a, i) => h('button', { class: 'chip', onClick: () => { pe.alternatives.splice(i, 1); touch(); drawAlts(); }, 'aria-label': `Togli alternativa ${exMap.get(a)?.name}` }, exMap.get(a)?.name || a, icon('chiudi'))));
      drawAlts();
      const rpeSel = h('select', { 'aria-label': 'RPE obiettivo', onChange: (e) => { pe.rpe = e.target.value ? Number(e.target.value) : null; touch(); } }, h('option', { value: '' }, 'Nessuno'), [6, 7, 8, 9, 10].map((v) => h('option', { value: String(v), selected: pe.rpe === v }, String(v))));
      const done = () => {
        const errore = errorePrescrizione(pe, ex);
        if (errore) { toast(errore); return; }
        close(); redraw();
      };
      return h('div', null, sheetBar(ex?.name || 'Esercizio', { onDone: done }),
        h('div', { class: 'row' }, num('Serie', 'sets'), time ? num('Min (s)', 'durationMin') : num('Rip. min', 'repsMin'), time ? num('Max (s)', 'durationMax') : num('Rip. max', 'repsMax')),
        perche.has(pe.id) ? perchePrescrizione(perche.get(pe.id)) : null,
        ex?.laterality === 'unilaterale' ? h('div', { style: 'margin:var(--sp-2) 0 var(--sp-1)' }, h('div', { class: 'row between' }, h('span', null, 'Serie per lato'), switchEl(!!pe.perLato, (v) => { pe.perLato = v; touch(); }, 'Serie per lato')),
          h('p', { class: 'foot', style: 'margin:var(--sp-1) 0 0' }, 'Acceso: 3 serie sono 3 per gamba (6 righe in seduta, Dx e Sx a turno). Spento: le serie sono righe totali, come nelle schede precedenti.')) : null,
        h('div', { class: 'row' }, h('label', { class: 'field grow' }, h('span', null, 'RPE obiettivo'), rpeSel), num('Recupero (s)', 'restSec')),
        supersetCampo(pe),
        h('label', { class: 'field' }, h('span', null, 'Ruolo nella scheda'), h('select', { 'aria-label': 'Ruolo nella scheda', onChange: (e) => { if (e.target.value) pe.ruolo = e.target.value; else delete pe.ruolo; touch(); } },
          h('option', { value: '' }, `Come nel catalogo (${RUOLI[ruoloDi(ex)]})`), Object.entries(RUOLI).map(([k, v]) => h('option', { value: k, selected: pe.ruolo === k }, v)))),
        h('p', { class: 'foot', style: 'margin:0 0 var(--sp-2)' }, `${RUOLI_CONTINUI.includes(pe.ruolo || ruoloDi(ex)) ? 'Principale, di potenza e di prevenzione restano stabili tra le versioni: si cambiano solo con un motivo.' : 'Complementare o di mobilità: può variare più liberamente.'}`),
        txt('Intento / esecuzione', 'intent', 'Per esempio: concentrica esplosiva'),
        txt('Come scegliere il carico', 'loadCriterion', 'Per esempio: 2–3 ripetizioni in riserva'),
        txt('Progressione', 'progression', 'Quando e come aumentare o ridurre', true),
        txt('Perché questo esercizio', 'rationale', 'Capacità allenata'),
        txt('Note tecniche', 'note', '', true),
        h('div', { class: 'flabel' }, 'Alternative'), alts,
        h('button', { class: 'btn sm plain pl-1 mt-1', onClick: async () => {
          const a = await pickExercise(repo, { title: 'Aggiungi alternativa', prefer: preferitiPerSostituzione(ex, [...exMap.values()]), exclude: [pe.exerciseId, ...pe.alternatives] });
          if (a) { exMap.set(a.id, a); pe.alternatives.push(a.id); touch(); drawAlts(); }
        } }, icon('piu'), 'Aggiungi alternativa'));
    }, { label: ex?.name });
  }

  function erroreScheda(sedute) {
    for (const s of sedute) {
      for (const pe of s.exercises) {
        const ex = exMap.get(pe.exerciseId);
        const errore = errorePrescrizione(pe, ex);
        if (errore) return `${ex?.name || pe.exerciseId}: ${errore}`;
      }
    }
    return null;
  }

  async function controlla() {
    const sessions = draft.sessions.filter((s) => s.exercises.length);
    if (!sessions.length) { toast('Aggiungi almeno un esercizio'); return; }
    const errore = erroreScheda(sessions);
    if (errore) { toast(errore); return; }
    // gli stessi controlli della scheda salvata (e delle proposte di Claude); quelli ignorati restano a parte con il motivo
    const salvata = existing ? await repo.getProgram(existing.id) : null;
    const settings = await repo.getSettings();
    const controlli = controlliProgramma({ version: { sessions }, exMap, profile: await repo.getProfile(), ignorati: salvata?.controlliIgnorati || [], recuperoPredefinito: settings.restDefaultSec });
    openSheet((close) => h('div', null, sheetBar('Controlli sulla scheda', { onDone: close, doneLabel: 'Chiudi' }),
      elencoControlli(controlli, existing ? { repo, programId: existing.id, aggiorna: () => { close(); controlla(); } } : {}),
      existing ? null : h('p', { class: 'foot mt-2' }, 'Per ignorare un controllo con un motivo, salva prima la scheda.')),
    { label: 'Controlli sulla scheda' });
  }

  async function save() {
    if (!draft.name.trim()) { toast('Dai un nome alla scheda'); name.focus(); return; }
    if (!draft.sessions.some((s) => s.exercises.length)) { toast('Aggiungi almeno un esercizio'); return; }
    const errore = erroreScheda(draft.sessions);
    if (errore) { toast(errore); return; }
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
    if (dirty && !(await askConfirm({ title: 'Uscire senza salvare?', text: 'Le modifiche a questa scheda andranno perse.', ok: 'Esci senza salvare', cancel: 'Resta', danger: true }))) return;
    location.hash = existing ? `#/schede/${existing.id}` : '#/schede';
  };
  const root = page({ title: existing ? 'Modifica scheda' : 'Nuova scheda', large: false, back: { onClick: back, label: 'Annulla' }, actions: [navButton('Salva', { onClick: save, strong: true })] },
    h('div', { style: 'height:8px' }),
    h('label', { class: 'field' }, h('span', null, 'Nome'), name),
    h('label', { class: 'field' }, h('span', null, 'Obiettivo'), goal),
    existing ? groupF('Se la versione attuale è già stata usata in una seduta, salvando nasce una nuova versione: le sedute passate non cambiano.') : null,
    guidata ? h('div', { class: 'notice info mt-2' }, icon('info'), h('div', null, h('b', null, 'Bozza dalla creazione guidata. '), 'Non è ancora salvata: cambia esercizi, serie e giorni come vuoi, poi tocca «Salva». Sotto ogni esercizio, «Perché questi numeri» spiega la proposta.')) : null,
    sessionsBox,
    h('button', { class: 'btn gray block mt-5', onClick: controlla }, 'Controlla la scheda'),
    h('button', { class: 'btn primary block mt-3', onClick: save }, 'Salva scheda'));
  draw();
  return root;
}

// ---- Importazione di una scheda da testo JSON
const ESEMPIO = {
  name: 'Esempio di formato',
  goal: 'Esempio: non è una scheda consigliata',
  sessions: [{ name: 'Seduta A', weekdays: [1, 4], exercises: [
    { exerciseId: 'goblet_squat', sets: 3, repsMin: 6, repsMax: 8, rpe: 7, restSec: 120, rationale: 'Forza di base degli arti inferiori' },
    { exerciseId: 'side_plank', sets: 2, perLato: true, durationMin: 20, durationMax: 30 },
  ] }],
};

export async function importa(ctx) {
  const { repo, go } = ctx;
  const tutti = await repo.listExercises({ withArchived: true });
  const known = new Set(tutti.map((e) => e.id));
  const exMap = new Map(tutti.map((e) => [e.id, e]));
  let result = null;
  const ta = h('textarea', { class: 'fs-sub', style: 'min-height:200px;font-family:ui-monospace,Menlo,monospace', placeholder: 'Incolla qui il testo JSON della scheda', 'aria-label': 'Testo della scheda', spellcheck: 'false' });
  const out = h('div', { class: 'mt-3' });
  const check = () => {
    result = null;
    const raw = ta.value.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    if (!raw) { replace(out, h('div', { class: 'notice warn' }, icon('info'), h('div', null, 'Incolla prima il testo della scheda.'))); return; }
    let obj;
    try { obj = JSON.parse(raw); } catch { replace(out, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, 'Il testo non è un JSON valido. Controlla di averlo copiato per intero.'))); return; }
    const r = validateProgramDraft(obj, known, exMap);
    if (!r.ok) { replace(out, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, h('b', null, 'Non posso importarla:'), h('ul', { class: 'pl-4', style: 'margin:var(--sp-2) 0 0' }, r.errors.map((e) => h('li', null, e)))))); return; }
    result = r.program;
    const nEx = r.program.sessions.reduce((t, s) => t + s.exercises.length, 0);
    replace(out, h('div', { class: 'card' }, h('h3', null, r.program.name), h('p', { class: 'muted mt-1' }, `${r.program.sessions.length} sedute · ${nEx} esercizi`),
      h('p', { class: 'foot mt-2' }, 'Verrà aggiunta come nuova scheda, senza modificare quelle esistenti.')),
      r.avvisi.length ? h('div', { class: 'notice warn mt-3' }, icon('attenzione'), h('div', null, h('b', null, 'Alcuni superset non sono stati applicati:'), h('ul', { class: 'pl-4', style: 'margin:var(--sp-2) 0 0' }, r.avvisi.map((x) => h('li', null, x))))) : null,
      h('button', { class: 'btn primary block mt-3', onClick: async () => {
        const { program } = await repo.createProgram({ ...result, origin: 'importata' });
        toast('Scheda importata'); go(`#/schede/${program.id}`);
      } }, 'Importa come nuova scheda'));
  };
  return page({ title: 'Importa scheda', back: { href: '#/schede', label: 'Schede' } },
    h('p', { class: 'muted mb-3' }, 'Incolla il testo di una scheda nel formato dell\'app. Viene controllato prima di essere importato e non sostituisce mai le schede esistenti.'),
    ta,
    h('div', { class: 'row mt-3' },
      h('button', { class: 'btn primary grow', onClick: check }, 'Controlla'),
      h('button', { class: 'btn gray grow', onClick: () => { ta.value = JSON.stringify(ESEMPIO, null, 2); check(); } }, 'Mostra esempio')),
    out);
}
