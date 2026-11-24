// Catalogo esercizi: elenco, scheda dettagliata con video, esercizi personali.
import { h, icon, page, list, cell, navButton, toast, askConfirm, empty, openSheet, sheetBar, groupH, groupF, section, switchEl, segmented } from './kit.js';
import { replace } from './dom.js';
import { CATEGORIE, PATTERN, ATTREZZI, LIVELLI, MISURE, GRUPPI, AMBITI, searchExercises, cleanVideoUrl } from '../core/catalog.js';
import { exerciseHistory } from '../core/calc.js';
import { schedeTabs } from './schede.js';
import { tagsFor, equipmentText, videoBlock, proposalBlock, CAT_ICON } from './comuni.js';
import { formatDate } from '../core/dates.js';

export async function list_(ctx) {
  const { repo } = ctx;
  const all = await repo.listExercises();
  let query = '';
  let cat = '';
  let grp = '';
  let amb = ''; // '' = tutti, 'ultimate', 'generale'
  const box = h('div');
  const chips = h('div', { class: 'chips' });
  const chipsGrp = h('div', { class: 'chips' });
  const ambito = h('div');
  const count = h('p', { class: 'foot', style: 'margin:0 var(--sp-1) var(--sp-2)' });
  function draw() {
    let items = searchExercises(all, query);
    if (amb) items = items.filter((e) => e.ambito === amb);
    if (grp) items = items.filter((e) => e.gruppo === grp);
    if (cat && amb !== 'generale') items = items.filter((e) => e.categoria === cat);
    count.textContent = `${items.length} ${items.length === 1 ? 'esercizio' : 'esercizi'}`;
    replace(box, items.length ? list(...items.map((e) => cell({ icon: CAT_ICON[e.categoria] || 'schede', tint: 't-gym', title: e.name, sub: `${GRUPPI[e.gruppo] || CATEGORIE[e.categoria]} · ${PATTERN[e.pattern]}${e.source === 'personale' ? ' · tuo' : ''}`, href: `#/esercizi/${e.id}` })))
      : h('div', { class: 'card muted', style: 'text-align:center' }, 'Nessun esercizio corrisponde alla ricerca.'));
    replace(ambito, segmented([['', 'Tutti'], ['ultimate', AMBITI.ultimate], ['generale', AMBITI.generale]], amb, (v) => { amb = v; if (v === 'generale') cat = ''; draw(); }, 'Tipo di esercizi'));
    replace(chipsGrp, h('button', { class: 'chip', 'aria-pressed': String(!grp), onClick: () => { grp = ''; draw(); } }, 'Tutti i muscoli'),
      ...Object.entries(GRUPPI).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(grp === k), onClick: () => { grp = grp === k ? '' : k; draw(); } }, v)));
    // categorie (forza, potenza, pliometria…): hanno senso soprattutto per gli esercizi per l'Ultimate
    replace(chips, ...(amb === 'generale' ? [] : [h('button', { class: 'chip', 'aria-pressed': String(!cat), onClick: () => { cat = ''; draw(); } }, 'Ogni categoria'),
      ...Object.entries(CATEGORIE).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(cat === k), onClick: () => { cat = cat === k ? '' : k; draw(); } }, v))]));
  }
  draw();
  return page({ title: 'Allenamento', actions: [navButton('piu', { href: '#/esercizi/nuovo', label: 'Nuovo esercizio' })] },
    schedeTabs('esercizi'),
    h('div', { class: 'field' }, h('input', { type: 'search', enterkeyhint: 'search', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', placeholder: 'Cerca: nome, muscolo (schiena, bicipiti…), movimento', 'aria-label': 'Cerca un esercizio', onInput: (e) => { query = e.target.value; draw(); } })),
    h('div', { style: 'margin:var(--sp-1) 0 var(--sp-3)' }, ambito), chipsGrp, chips, count, box);
}
export { list_ as list };

export async function detail(ctx, { id }) {
  const { repo } = ctx;
  const all = await repo.listExercises({ withArchived: true });
  const ex = all.find((e) => e.id === id);
  if (!ex) return page({ title: 'Esercizio', back: { href: '#/esercizi', label: 'Esercizi' } }, empty('info', 'Non trovato', 'Questo esercizio non è nel catalogo.'));
  const byId = new Map(all.map((e) => [e.id, e]));
  const hist = exerciseHistory(await repo.listWorkouts(), ex.id);
  const root = page({ title: ex.name, sub: ex.capacita || undefined, back: { href: '#/esercizi', label: 'Esercizi' }, actions: ex.source === 'personale' ? [navButton('Modifica', { href: `#/esercizi/${ex.id}/modifica` })] : [] });
  root.append(tagsFor(ex));
  if (ex.archived) root.append(h('div', { class: 'notice warn mt-3' }, icon('archivio'), h('div', null, 'Esercizio archiviato: non compare nelle ricerche, ma resta nello storico.')));
  if (ex.equipment?.length) root.append(h('p', { class: 'foot', style: 'margin:var(--sp-3) var(--sp-1) 0' }, `Attrezzatura: ${equipmentText(ex)}`));
  const sec = (title, text) => (text ? [groupH(title), h('div', { class: 'card' }, h('p', { style: 'line-height:1.45' }, text))] : []);
  if (ex.muscoli) root.append(h('p', { class: 'foot', style: 'margin:var(--sp-3) var(--sp-1) 0' }, `Muscoli coinvolti: ${ex.muscoli}`));
  root.append(...sec('Come si esegue', ex.instructions), ...sec('Errori comuni', ex.errors), ...sec('Quando fermarsi', ex.stop));
  if (ex.proposta) root.append(groupH('Come proporlo'), proposalBlock(ex));
  if (ex.caution) root.append(h('div', { class: 'notice warn mt-3' }, icon('attenzione'), h('div', null, ex.caution)));
  const rel = (title, ids) => (ids?.length ? [groupH(title), h('div', { class: 'chips', style: 'flex-wrap:wrap' }, ids.filter((i) => byId.has(i)).map((i) => h('a', { class: 'chip', href: `#/esercizi/${i}` }, byId.get(i).name)))] : []);
  root.append(...rel('Versione più semplice', ex.regress), ...rel('Progressione', ex.progress), ...rel('Equivalenti per funzione', ex.equivalents));

  // ---- video
  const vbox = h('div');
  // I link curati si possono togliere (restano in `videosHidden` e si possono ripristinare); i tuoi si tolgono davvero.
  // Per gli esercizi personali la lista `videos` è tutta tua.
  const save = (videos, hidden) => repo.patchExercise(ex.id, ex.source === 'personale' ? { videos } : { videos, videosHidden: hidden });
  const ownList = () => (ex.source === 'personale' ? ex.videos || [] : (ex.videos || []).filter((v) => v.own));
  const drawVideos = () => {
    replace(vbox, videoBlock(ex));
    const manage = (ex.videos || []).map((v) => cell({ title: `Togli «${v.label || 'video'}»`, sub: v.own ? 'Se il link non funziona o non mostra l\'esercizio giusto' : 'Link curato dall\'app: se non funziona o non è quello giusto, toglilo e aggiungi il tuo', cls: 'danger', chevron: false, onClick: async () => {
      if (!(await askConfirm({ title: 'Togliere questo link?', text: `«${v.label || v.url}» non verrà più mostrato${v.own ? '' : ' (potrai ripristinare i link curati)'}.`, ok: 'Togli', danger: true }))) return;
      const before = { videos: ex.videos, hidden: ex.videosHidden || [] };
      const nuovoOwn = ownList().filter((x) => x.url !== v.url);
      const nascosti = v.own || ex.source === 'personale' ? before.hidden : [...new Set([...before.hidden, v.url])];
      await save(nuovoOwn, nascosti);
      ex.videos = ex.videos.filter((x) => x.url !== v.url); ex.videosHidden = nascosti;
      drawVideos();
      toast('Link tolto', { action: { label: 'Annulla', fn: async () => { await save(ex.source === 'personale' ? before.videos : before.videos.filter((x) => x.own), before.hidden); ex.videos = before.videos; ex.videosHidden = before.hidden; drawVideos(); } } });
    } }));
    const ripristina = (ex.videosHidden || []).length ? cell({ icon: 'ripristina', tint: 't-gray', title: 'Ripristina i link curati', sub: `${ex.videosHidden.length} tolti`, cls: 'accent', chevron: false, onClick: async () => { await save(ownList(), []); toast('Link curati ripristinati'); ctx.render(); } }) : null;
    vbox.append(h('div', { class: 'mt-3' }, list(...manage, ripristina, cell({ icon: 'piu', tint: 't-gray', title: 'Aggiungi un tuo link', onClick: addVideo, cls: 'accent' }))));
  };
  function addVideo() {
    openSheet((close, cancel) => {
      const label = h('input', { type: 'text', placeholder: 'Per esempio: tecnica base', 'aria-label': 'Etichetta' });
      const url = h('input', { type: 'url', inputmode: 'url', placeholder: 'https://…', 'aria-label': 'Indirizzo del video', autocapitalize: 'off' });
      const err = h('p', { class: 'foot', style: 'color:var(--danger);min-height:20px' });
      const save = async () => {
        const clean = cleanVideoUrl(url.value);
        if (!clean) { err.textContent = 'Indirizzo non valido: deve iniziare con https://'; return; }
        let host = ''; try { host = new URL(clean).hostname.replace(/^www\./, ''); } catch { /* già validato */ }
        const nuovo = { url: clean, label: label.value.trim() || 'Video', source: host, own: true, addedAt: new Date().toISOString().slice(0, 10) };
        await save([...ownList(), nuovo], ex.videosHidden || []);
        ex.videos = [...(ex.videos || []), nuovo];
        close(); toast('Link aggiunto'); drawVideos();
      };
      return h('div', null, sheetBar('Aggiungi un video', { onCancel: cancel, onDone: save, doneLabel: 'Aggiungi' }),
        h('label', { class: 'field' }, h('span', null, 'Indirizzo'), url), h('label', { class: 'field' }, h('span', null, 'Etichetta'), label), err,
        h('p', { class: 'foot' }, 'Solo indirizzi https. Controlla tu che il video mostri l\'esercizio giusto.'));
    }, { label: 'Aggiungi un video', guard: true });
  }
  root.append(groupH('Video'), vbox);
  drawVideos();

  const note = h('textarea', { placeholder: 'Appunti tuoi (impostazioni, sensazioni, varianti…)', 'aria-label': 'Nota personale', onChange: async (e) => { await repo.patchExercise(ex.id, { userNote: e.target.value.trim() }); toast('Nota salvata'); } }, ex.userNote || '');
  root.append(groupH('La tua nota'), note);

  const acts = [];
  if (hist.length) acts.push(cell({ icon: 'progressi', tint: 't-gym', title: 'Progressi', sub: `${hist.length} ${hist.length === 1 ? 'seduta' : 'sedute'} · ultima ${formatDate(hist[hist.length - 1].date)}`, href: `#/progressi/esercizio/${ex.id}` }));
  acts.push(cell({ title: ex.archived ? 'Ripristina esercizio' : 'Archivia esercizio', cls: ex.archived ? 'accent' : 'danger', chevron: false, onClick: async () => { await repo.setArchived(ex.id, !ex.archived); toast(ex.archived ? 'Ripristinato' : 'Archiviato'); ctx.render(); } }));
  root.append(section(null, {}, list(...acts)));
  return root;
}

export async function form(ctx, { id }) {
  const { repo, go } = ctx;
  const cur = id ? (await repo.listExercises({ withArchived: true })).find((e) => e.id === id) : null;
  if (id && (!cur || cur.source !== 'personale')) return page({ title: 'Esercizio', back: { href: '#/esercizi', label: 'Esercizi' } }, empty('info', 'Esercizio del catalogo', 'Gli esercizi del catalogo non si modificano: puoi aggiungere link video e una nota personale dalla loro scheda, oppure crearne uno tuo.'));
  const d = cur ? { ...cur } : { name: '', aliases: [], categoria: 'forza', gruppo: 'gambe', muscoli: '', pattern: 'squat', measure: 'kg_reps', laterality: 'bilaterale', level: 1, equipment: [], instructions: '', errors: '', caution: '', capacita: '' };
  const txt = (label, key, ph = '', area = false) => h('label', { class: 'field' }, h('span', null, label), h(area ? 'textarea' : 'input', { type: 'text', value: d[key] || '', placeholder: ph, onInput: (e) => { d[key] = e.target.value; } }, area ? d[key] || '' : null));
  const sel = (label, key, opts, num = false) => h('label', { class: 'field' }, h('span', null, label),
    h('select', { onChange: (e) => { d[key] = num ? Number(e.target.value) : e.target.value; } }, Object.entries(opts).map(([k, v]) => h('option', { value: k, selected: String(d[key]) === k }, v))));
  const eq = h('div', { class: 'checks' }, Object.entries(ATTREZZI).map(([k, v]) => h('label', null, h('input', { type: 'checkbox', checked: d.equipment.includes(k), onChange: (e) => { d.equipment = e.target.checked ? [...d.equipment, k] : d.equipment.filter((x) => x !== k); } }), v)));
  const save = async () => {
    if (!d.name.trim()) { toast('Serve un nome'); return; }
    const rec = await repo.saveCustomExercise({ ...d, name: d.name.trim(), equipment: d.equipment.length ? d.equipment : ['corpo-libero'] });
    toast('Esercizio salvato'); go(`#/esercizi/${rec.id}`);
  };
  return page({ title: cur ? 'Modifica esercizio' : 'Nuovo esercizio', large: false, back: { href: cur ? `#/esercizi/${cur.id}` : '#/esercizi', label: 'Annulla' }, actions: [navButton('Salva', { onClick: save, strong: true })] },
    h('div', { style: 'height:8px' }),
    txt('Nome', 'name', 'Per esempio: Split squat con elastico'),
    h('label', { class: 'field' }, h('span', null, 'Altri nomi (separati da virgola)'), h('input', { type: 'text', value: (d.aliases || []).join(', '), onInput: (e) => { d.aliases = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); } })),
    h('div', { class: 'grid2' }, sel('Categoria', 'categoria', CATEGORIE), sel('Movimento', 'pattern', PATTERN)),
    sel('Gruppo muscolare', 'gruppo', GRUPPI),
    sel('Cosa registri in ogni serie', 'measure', MISURE),
    h('div', { class: 'grid2' }, sel('Lavoro', 'laterality', { bilaterale: 'Bilaterale', unilaterale: 'Unilaterale (Dx/Sx)' }), sel('Livello tecnico', 'level', LIVELLI, true)),
    h('div', { class: 'field' }, h('span', null, 'Attrezzatura'), eq),
    h('div', { class: 'list' }, h('div', { class: 'cell' }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Usa il peso corporeo'), h('div', { class: 's' }, 'Se non indichi un carico, vale il tuo peso corporeo (per trazioni, parallele…)')), switchEl(!!d.pesoCorporeo, (v) => { d.pesoCorporeo = v; }, 'Usa il peso corporeo'))),
    txt('Capacità allenata', 'capacita'), txt('Come si esegue', 'instructions', '', true), txt('Errori comuni', 'errors', '', true), txt('Cautele', 'caution', '', true),
    groupF('Le indicazioni sono tue: l\'app non le verifica.'),
    h('button', { class: 'btn primary block mt-4', onClick: save }, 'Salva esercizio'));
}
