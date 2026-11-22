// Componenti condivisi tra le schermate.
import { h, icon, openSheet, append, tile, list, cell, sheetBar, toast } from './kit.js';
import { CATEGORIE, PATTERN, ATTREZZI, LIVELLI, videoSearchUrl, searchExercises } from '../core/catalog.js';
import { kgFmt } from '../core/calc.js';
import { formatDate } from '../core/dates.js';

export function setText(s, measure) {
  const side = s.side ? `${s.side === 'dx' ? 'Dx' : 'Sx'} · ` : '';
  const kg = s.load > 0 ? `${kgFmt(s.load)} kg${s.autoBodyweight ? ' (corpo)' : ''}` : '— kg';
  const dur = `${s.durationSec ?? '—'} s`;
  if (measure === 'kg_reps') return `${side}${kg} × ${s.reps ?? '—'}`;
  if (measure === 'reps') return `${side}${s.reps ?? '—'} rip`;
  if (measure === 'time') return side + dur;
  return `${side}${kg} · ${dur}`;
}

export function effortText(s) {
  if (s.rpe) return `RPE ${s.rpe}`;
  if (s.rir != null) return `RIR ${s.rir}`;
  return '';
}

// Icona e colore per categoria di esercizio
export const CAT_ICON = { forza: 'schede', potenza: 'fiamma', pliometria: 'tendenza', core: 'anelli', prevenzione: 'cuore', mobilita: 'regola', condizionamento: 'cronometro' };

export function tagsFor(ex) {
  return h('div', { class: 'tags' },
    h('span', { class: 'tag' }, CATEGORIE[ex.categoria] || ex.categoria),
    h('span', { class: 'tag' }, PATTERN[ex.pattern] || ex.pattern),
    h('span', { class: 'tag' }, ex.laterality === 'unilaterale' ? 'Unilaterale' : 'Bilaterale'),
    h('span', { class: 'tag' }, LIVELLI[ex.level] || ex.level));
}

export function equipmentText(ex) {
  return (ex.equipment || []).map((k) => ATTREZZI[k] || k).join(', ');
}

// Link ai video: quelli curati (con data di verifica) e, sempre, la ricerca di ripiego.
export function videoBlock(ex) {
  const vids = ex.videos || [];
  const items = vids.map((v) => cell({
    icon: 'video', tint: 't-danger', title: v.label || 'Video',
    sub: [v.source, v.lang, v.verifiedAt ? `verificato il ${formatDate(v.verifiedAt)}` : v.own ? 'aggiunto da te' : ''].filter(Boolean).join(' · '),
    href: v.url,
  }));
  const l = list(...items, cell({ icon: 'cerca', tint: 't-gray', title: vids.length ? 'Cerca altri video' : 'Cerca su YouTube', sub: vids.length ? null : 'Nessun video curato: i risultati li scegli tu', href: videoSearchUrl(ex) }));
  l.querySelectorAll('a').forEach((a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  return l;
}

function line(title, text) {
  return text ? h('div', null, h('div', { class: 'group-h', style: 'margin-left:0' }, title), h('p', { style: 'line-height:1.45' }, text)) : null;
}

export function exerciseInfoBody(ex) {
  return h('div', null,
    tagsFor(ex),
    ex.equipment?.length ? h('p', { class: 'foot', style: 'margin-top:10px' }, `Attrezzatura: ${equipmentText(ex)}`) : null,
    line('Come si esegue', ex.instructions),
    line('Errori comuni', ex.errors),
    line('Quando fermarsi', ex.stop),
    ex.caution ? h('div', { class: 'notice warn', style: 'margin-top:14px' }, icon('attenzione'), h('div', null, ex.caution)) : null,
    ex.userNote ? line('La tua nota', ex.userNote) : null,
    h('div', { class: 'group-h', style: 'margin-left:0' }, 'Video'),
    videoBlock(ex));
}

export function showExercise(ex) {
  openSheet((close) => h('div', null,
    sheetBar(ex.name, { onDone: () => close(), doneLabel: 'Fine' }),
    exerciseInfoBody(ex),
    h('a', { class: 'btn block gray', style: 'margin-top:16px', href: `#/esercizi/${ex.id}`, onClick: () => close() }, 'Scheda completa dell\'esercizio')), { label: ex.name });
}

// Selettore di esercizio. `prefer`: ID suggeriti mostrati per primi (per esempio gli equivalenti).
export function pickExercise(repo, { title = 'Scegli esercizio', prefer = [], exclude = [] } = {}) {
  return new Promise(async (resolve) => {
    const all = (await repo.listExercises()).filter((e) => !exclude.includes(e.id));
    let query = '';
    let cat = '';
    let decided = false;
    openSheet((close) => {
      const box = h('div');
      const search = h('input', { type: 'search', placeholder: 'Cerca per nome, categoria, movimento', 'aria-label': 'Cerca esercizio', onInput: (e) => { query = e.target.value; draw(); } });
      const chips = h('div', { class: 'chips' });
      const choose = (e) => { decided = true; resolve(e); close(); };
      const row = (e) => cell({ icon: CAT_ICON[e.categoria] || 'schede', tint: 't-gym', title: e.name, sub: `${CATEGORIE[e.categoria]} · ${PATTERN[e.pattern]}${e.source === 'personale' ? ' · tuo' : ''}`, onClick: () => choose(e) });
      function draw() {
        let items = searchExercises(all, query);
        if (cat) items = items.filter((e) => e.categoria === cat);
        const sug = !query && !cat ? items.filter((e) => prefer.includes(e.id)) : [];
        const rest = items.filter((e) => !sug.includes(e));
        box.replaceChildren();
        if (sug.length) append(box, [h('div', { class: 'group-h' }, 'Equivalenti e alternative'), list(...sug.map(row)), h('div', { class: 'group-h' }, 'Tutti gli esercizi')]);
        if (!items.length) box.append(h('p', { class: 'muted', style: 'text-align:center;padding:24px' }, 'Nessun esercizio trovato.'));
        else box.append(list(...rest.map(row)));
        chips.replaceChildren(
          h('button', { class: 'chip', 'aria-pressed': String(!cat), onClick: () => { cat = ''; draw(); } }, 'Tutti'),
          ...Object.entries(CATEGORIE).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(cat === k), onClick: () => { cat = cat === k ? '' : k; draw(); } }, v)));
      }
      draw();
      return h('div', null, sheetBar(title, { onCancel: () => close() }), h('div', { class: 'field' }, search), chips, box);
    }, { onClose: () => { if (!decided) resolve(null); }, label: title });
  });
}

export function statTile(value, label, { unit, icon: ic, tint } = {}) {
  return h('div', { class: 'card' },
    ic ? h('div', { class: `card-h ${tint || ''}` }, icon(ic), h('span', null, label)) : h('div', { class: 'foot', style: 'margin-bottom:4px' }, label),
    h('div', { class: 'mid' }, value, unit ? h('small', { class: 'muted', style: 'font-size:15px;margin-left:3px' }, unit) : null));
}

// Evita di aprire una seconda seduta mentre ce n'è già una in corso: propone di riprendere quella.
export async function conControlloSeduta(ctx, avvia) {
  const running = await ctx.repo.inProgress();
  if (!running) return avvia();
  return openSheet((close) => h('div', null, h('h2', null, 'Hai già una seduta in corso'),
    h('p', { class: 'muted', style: 'margin-bottom:16px' }, `«${running.name}» del ${formatDate(running.date)} non è ancora chiusa.`),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary block', onClick: () => { close(); ctx.go(`#/seduta/${running.id}`); } }, 'Riprendi quella'),
      h('button', { class: 'btn gray block', onClick: () => { close(); avvia(); } }, 'Inizia una nuova (l\'altra resta aperta)'),
      h('button', { class: 'btn plain block', onClick: () => close() }, 'Annulla'))));
}

export function undoToast(msg, fn) {
  toast(msg, { action: { label: 'Annulla', fn } });
}

export { tile };
