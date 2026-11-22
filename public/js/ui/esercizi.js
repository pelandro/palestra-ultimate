// Catalogo esercizi: elenco, scheda dettagliata con video, creazione di esercizi propri.
import { h, icon, topBar, toast, askConfirm, empty, openSheet } from './kit.js';
import { replace } from './dom.js';
import { CATEGORIE, PATTERN, ATTREZZI, LIVELLI, MISURE, searchExercises, cleanVideoUrl } from '../core/catalog.js';
import { exerciseHistory } from '../core/calc.js';
import { schedeTabs } from './schede.js';
import { tagsFor, equipmentText, videoBlock } from './comuni.js';
import { formatDate } from '../core/dates.js';

export async function list(ctx) {
  const { repo } = ctx;
  const all = await repo.listExercises();
  let query = '';
  let cat = '';
  const box = h('div', { class: 'list' });
  const chips = h('div', { class: 'chips', style: 'margin-bottom:12px' });
  const count = h('p', { class: 'muted small', style: 'margin:0 0 8px' });
  function draw() {
    let items = searchExercises(all, query);
    if (cat) items = items.filter((e) => e.categoria === cat);
    count.textContent = `${items.length} esercizi`;
    replace(box, ...(items.length ? items.map((e) => h('a', { class: 'item', href: `#/esercizi/${e.id}` },
      h('div', { class: 'grow' }, h('div', { class: 't' }, e.name), h('div', { class: 'muted small' }, `${CATEGORIE[e.categoria]} · ${PATTERN[e.pattern]}${e.source === 'personale' ? ' · tuo' : ''}`)), icon('avanti', 'chev')))
      : [h('div', { class: 'empty' }, 'Nessun esercizio corrisponde alla ricerca.')]));
    replace(chips, h('button', { class: 'chip', 'aria-pressed': String(!cat), onClick: () => { cat = ''; draw(); } }, 'Tutti'),
      ...Object.entries(CATEGORIE).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(cat === k), onClick: () => { cat = cat === k ? '' : k; draw(); } }, v)));
  }
  draw();
  return h('div', null,
    topBar('Esercizi', { actions: [h('a', { class: 'btn small primary', href: '#/esercizi/nuovo' }, icon('piu'), 'Nuovo')] }),
    schedeTabs('esercizi'),
    h('div', { class: 'field' }, h('input', { type: 'search', placeholder: 'Cerca un esercizio', 'aria-label': 'Cerca un esercizio', onInput: (e) => { query = e.target.value; draw(); } })),
    chips, count, box);
}

export async function detail(ctx, { id }) {
  const { repo, go } = ctx;
  const all = await repo.listExercises({ withArchived: true });
  const ex = all.find((e) => e.id === id);
  if (!ex) return h('div', null, topBar('Esercizio non trovato', { back: '#/esercizi' }), empty('schede', 'Non esiste', 'Questo esercizio non è nel catalogo.'));
  const byId = new Map(all.map((e) => [e.id, e]));
  const workouts = await repo.listWorkouts();
  const hist = exerciseHistory(workouts, ex.id);
  const root = h('div', null, topBar(ex.name, { back: '#/esercizi', sub: ex.capacita || undefined }));
  root.append(tagsFor(ex));
  if (ex.archived) root.append(h('div', { class: 'notice', style: 'margin-top:12px' }, 'Esercizio archiviato: non compare nelle ricerche, ma resta nello storico.'));
  if (ex.equipment?.length) root.append(h('p', { class: 'muted small', style: 'margin-top:10px' }, `Attrezzatura: ${equipmentText(ex)}`));
  const sec = (title, text) => text ? [h('div', { class: 'eyebrow' }, title), h('p', null, text)] : [];
  root.append(...sec('Come si esegue', ex.instructions), ...sec('Errori comuni', ex.errors), ...sec('Quando fermarsi', ex.stop));
  if (ex.caution) root.append(h('div', { class: 'notice', style: 'margin-top:14px' }, ex.caution));
  const rel = (title, ids) => ids?.length ? [h('div', { class: 'eyebrow' }, title), h('div', { class: 'chips' }, ids.filter((i) => byId.has(i)).map((i) => h('a', { class: 'chip', href: `#/esercizi/${i}`, style: 'display:inline-flex;align-items:center;text-decoration:none' }, byId.get(i).name)))] : [];
  root.append(...rel('Versione più semplice', ex.regress), ...rel('Progressione', ex.progress), ...rel('Equivalenti per funzione', ex.equivalents));

  // ---- video
  const vbox = h('div');
  const drawVideos = () => {
    replace(vbox, videoBlock(ex));
    (ex.videos || []).forEach((v, i) => vbox.append(h('button', { class: 'btn ghost small', style: 'margin-top:8px', onClick: async () => {
      if (!(await askConfirm({ title: 'Togliere questo link?', text: `«${v.label || v.url}» non verrà più mostrato per questo esercizio.`, ok: 'Togli', danger: true }))) return;
      ex.videos = ex.videos.filter((_, k) => k !== i);
      await repo.patchExercise(ex.id, { videos: ex.videos });
      toast('Link tolto'); drawVideos();
    } }, `Il link «${v.label || 'video'}» non funziona? Toglilo`)));
    vbox.append(h('button', { class: 'btn block', style: 'margin-top:10px', onClick: addVideo }, icon('piu'), 'Aggiungi un tuo link'));
  };
  function addVideo() {
    openSheet((close) => {
      const label = h('input', { type: 'text', placeholder: 'Etichetta (per esempio: tecnica base)', 'aria-label': 'Etichetta' });
      const url = h('input', { type: 'url', inputmode: 'url', placeholder: 'https://…', 'aria-label': 'Indirizzo del video', autocapitalize: 'off' });
      const err = h('p', { class: 'small', style: 'color:var(--danger);min-height:20px' });
      return h('div', null, h('h2', null, 'Aggiungi un link video'),
        h('label', { class: 'field' }, h('span', null, 'Indirizzo'), url), h('label', { class: 'field' }, h('span', null, 'Etichetta'), label), err,
        h('p', { class: 'muted small' }, 'Sono accettati solo indirizzi https. Controlla tu che il video mostri l\'esercizio giusto.'),
        h('div', { class: 'row', style: 'margin-top:12px' },
          h('button', { class: 'btn ghost grow', onClick: () => close() }, 'Annulla'),
          h('button', { class: 'btn primary grow', onClick: async () => {
            const clean = cleanVideoUrl(url.value);
            if (!clean) { err.textContent = 'Indirizzo non valido: deve iniziare con https://'; return; }
            let host = ''; try { host = new URL(clean).hostname.replace(/^www\./, ''); } catch { /* già validato */ }
            ex.videos = [...(ex.videos || []), { url: clean, label: label.value.trim() || 'Video', source: host, own: true, addedAt: new Date().toISOString().slice(0, 10) }];
            await repo.patchExercise(ex.id, { videos: ex.videos });
            close(); toast('Link aggiunto'); drawVideos();
          } }, 'Aggiungi')));
    });
  }
  root.append(h('div', { class: 'eyebrow' }, 'Video'), vbox);
  drawVideos();

  // ---- nota personale
  const note = h('textarea', { placeholder: 'Appunti tuoi su questo esercizio (impostazioni, sensazioni, varianti…)', 'aria-label': 'Nota personale', onChange: async (e) => { await repo.patchExercise(ex.id, { userNote: e.target.value.trim() }); toast('Nota salvata'); } }, ex.userNote || '');
  root.append(h('div', { class: 'eyebrow' }, 'La tua nota'), note);

  if (hist.length) root.append(h('a', { class: 'btn block', style: 'margin-top:16px', href: `#/progressi/esercizio/${ex.id}` }, icon('progressi'), `Progressi (${hist.length} ${hist.length === 1 ? 'seduta' : 'sedute'}, ultima il ${formatDate(hist[hist.length - 1].date)})`));
  const actions = h('div', { class: 'row wrap', style: 'margin-top:16px' });
  if (ex.source === 'personale') actions.append(h('a', { class: 'btn ghost grow', href: `#/esercizi/${ex.id}/modifica` }, icon('matita'), 'Modifica'));
  actions.append(h('button', { class: 'btn ghost grow', onClick: async () => { await repo.setArchived(ex.id, !ex.archived); toast(ex.archived ? 'Ripristinato' : 'Archiviato'); ctx.render(); } }, ex.archived ? 'Ripristina' : 'Archivia'));
  root.append(actions);
  return root;
}

export async function form(ctx, { id }) {
  const { repo, go } = ctx;
  const cur = id ? (await repo.listExercises({ withArchived: true })).find((e) => e.id === id) : null;
  if (id && (!cur || cur.source !== 'personale')) return h('div', null, topBar('Non modificabile', { back: '#/esercizi' }), empty('schede', 'Esercizio del catalogo', 'Gli esercizi del catalogo non si modificano: puoi aggiungere link video e una nota personale dalla loro scheda, oppure crearne uno tuo.'));
  const d = cur ? { ...cur } : { name: '', aliases: [], categoria: 'forza', pattern: 'squat', measure: 'kg_reps', laterality: 'bilaterale', level: 1, equipment: [], instructions: '', errors: '', caution: '', capacita: '' };
  const txt = (label, key, ph = '', area = false) => h('label', { class: 'field' }, h('span', null, label), h(area ? 'textarea' : 'input', { type: 'text', value: d[key] || '', placeholder: ph, onInput: (e) => { d[key] = e.target.value; } }, area ? d[key] || '' : null));
  const sel = (label, key, opts, num = false) => h('label', { class: 'field' }, h('span', null, label),
    h('select', { onChange: (e) => { d[key] = num ? Number(e.target.value) : e.target.value; } }, Object.entries(opts).map(([k, v]) => h('option', { value: k, selected: String(d[key]) === k }, v))));
  const eq = h('div', { class: 'checks' }, Object.entries(ATTREZZI).map(([k, v]) => h('label', null, h('input', { type: 'checkbox', checked: d.equipment.includes(k), onChange: (e) => { d.equipment = e.target.checked ? [...d.equipment, k] : d.equipment.filter((x) => x !== k); } }), v)));
  return h('div', null, topBar(cur ? 'Modifica esercizio' : 'Nuovo esercizio', { back: cur ? `#/esercizi/${cur.id}` : '#/esercizi' }),
    txt('Nome', 'name', 'Per esempio: Split squat con elastico'),
    h('label', { class: 'field' }, h('span', null, 'Altri nomi (separati da virgola)'), h('input', { type: 'text', value: (d.aliases || []).join(', '), onInput: (e) => { d.aliases = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); } })),
    sel('Categoria', 'categoria', CATEGORIE), sel('Pattern di movimento', 'pattern', PATTERN),
    sel('Cosa registri in ogni serie', 'measure', MISURE),
    sel('Lavoro', 'laterality', { bilaterale: 'Bilaterale', unilaterale: 'Unilaterale (Dx/Sx)' }),
    sel('Livello tecnico', 'level', LIVELLI, true),
    h('div', { class: 'field' }, h('span', null, 'Attrezzatura'), eq),
    txt('Capacità allenata', 'capacita'), txt('Come si esegue', 'instructions', '', true), txt('Errori comuni', 'errors', '', true), txt('Cautele', 'caution', '', true),
    h('button', { class: 'btn primary big block', onClick: async () => {
      if (!d.name.trim()) { toast('Serve un nome'); return; }
      const rec = await repo.saveCustomExercise({ ...d, name: d.name.trim(), equipment: d.equipment.length ? d.equipment : ['corpo-libero'] });
      toast('Esercizio salvato'); go(`#/esercizi/${rec.id}`);
    } }, 'Salva esercizio'));
}
