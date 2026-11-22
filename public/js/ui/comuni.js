// Componenti condivisi tra le schermate.
import { h, icon, openSheet, append } from './kit.js';
import { CATEGORIE, PATTERN, ATTREZZI, LIVELLI, videoSearchUrl } from '../core/catalog.js';
import { kgFmt } from '../core/calc.js';
import { formatDate } from '../core/dates.js';

export function setText(s, measure) {
  const side = s.side ? `${s.side === 'dx' ? 'Dx' : 'Sx'} · ` : '';
  const kg = s.load > 0 ? `${kgFmt(s.load)} kg` : '— kg';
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

export function tagsFor(ex) {
  return h('div', { class: 'tags' },
    h('span', { class: 'badge tag' }, CATEGORIE[ex.categoria] || ex.categoria),
    h('span', { class: 'badge tag' }, PATTERN[ex.pattern] || ex.pattern),
    h('span', { class: 'badge tag' }, ex.laterality === 'unilaterale' ? 'Unilaterale' : 'Bilaterale'),
    h('span', { class: 'badge tag' }, `Livello: ${LIVELLI[ex.level] || ex.level}`),
  );
}

export function equipmentText(ex) {
  return (ex.equipment || []).map((k) => ATTREZZI[k] || k).join(', ');
}

// Link ai video: quelli curati (con data di verifica) e, sempre, la ricerca di ripiego.
export function videoBlock(ex) {
  const vids = ex.videos || [];
  const box = h('div', { class: 'stack' });
  for (const v of vids) {
    box.append(h('a', { class: 'btn block', href: v.url, target: '_blank', rel: 'noopener noreferrer' }, icon('video'),
      h('span', { class: 'grow', style: 'text-align:left' }, v.label || 'Video', v.source ? h('small', { class: 'muted', style: 'display:block;font-weight:500' }, `${v.source}${v.verifiedAt ? ` · verificato il ${formatDate(v.verifiedAt)}` : ''}`) : null)));
  }
  box.append(h('a', { class: `btn block ${vids.length ? 'ghost' : ''}`, href: videoSearchUrl(ex), target: '_blank', rel: 'noopener noreferrer' }, icon('video'), vids.length ? 'Cerca altri video' : 'Cerca su YouTube'));
  if (!vids.length) box.append(h('p', { class: 'muted small' }, 'Nessun video curato per questo esercizio: la ricerca si apre su YouTube e il video lo scegli tu. Puoi aggiungere un tuo link dalla scheda dell\'esercizio.'));
  return box;
}

function line(title, text) {
  return text ? h('div', null, h('div', { class: 'eyebrow', style: 'margin:14px 0 4px' }, title), h('p', null, text)) : null;
}

export function exerciseInfoBody(ex) {
  return h('div', null,
    tagsFor(ex),
    ex.equipment?.length ? h('p', { class: 'muted small', style: 'margin-top:8px' }, `Attrezzatura: ${equipmentText(ex)}`) : null,
    line('Come si esegue', ex.instructions),
    line('Errori comuni', ex.errors),
    line('Quando fermarsi', ex.stop),
    ex.caution ? h('div', { class: 'notice', style: 'margin-top:14px' }, ex.caution) : null,
    ex.userNote ? line('La tua nota', ex.userNote) : null,
    h('div', { class: 'eyebrow' }, 'Video'),
    videoBlock(ex),
  );
}

export function showExercise(ex) {
  openSheet((close) => h('div', null,
    h('h2', null, ex.name),
    exerciseInfoBody(ex),
    h('div', { class: 'row', style: 'margin-top:16px' },
      h('a', { class: 'btn ghost grow', href: `#/esercizi/${ex.id}`, onClick: () => close() }, 'Scheda completa'),
      h('button', { class: 'btn primary grow', onClick: () => close() }, 'Chiudi'))));
}

// Selettore di esercizio. `prefer`: ID suggeriti mostrati per primi (per esempio gli equivalenti).
export function pickExercise(repo, { title = 'Scegli esercizio', prefer = [], exclude = [] } = {}) {
  return new Promise(async (resolve) => {
    const all = (await repo.listExercises()).filter((e) => !exclude.includes(e.id));
    let query = '';
    let cat = '';
    let decided = false;
    const { searchExercises } = await import('../core/catalog.js');
    openSheet((close) => {
      const list = h('div', { class: 'list' });
      const search = h('input', { type: 'search', placeholder: 'Cerca (nome, categoria, pattern)', 'aria-label': 'Cerca esercizio', onInput: (e) => { query = e.target.value; draw(); } });
      const chips = h('div', { class: 'chips' });
      const choose = (e) => { decided = true; resolve(e); close(); };
      function draw() {
        let items = searchExercises(all, query);
        if (cat) items = items.filter((e) => e.categoria === cat);
        const sug = !query && !cat ? items.filter((e) => prefer.includes(e.id)) : [];
        const rest = items.filter((e) => !sug.includes(e));
        list.replaceChildren();
        const row = (e) => h('button', { class: 'item', onClick: () => choose(e) }, h('div', { class: 'grow' }, h('div', { class: 't' }, e.name), h('div', { class: 'muted small' }, `${CATEGORIE[e.categoria]} · ${PATTERN[e.pattern]}${e.source === 'personale' ? ' · tuo' : ''}`)), icon('avanti', 'chev'));
        if (sug.length) append(list, [h('div', { class: 'eyebrow', style: 'margin:10px 16px 4px' }, 'Equivalenti e alternative'), sug.map(row), h('div', { class: 'eyebrow', style: 'margin:10px 16px 4px' }, 'Tutti')]);
        if (!items.length) list.append(h('div', { class: 'empty' }, 'Nessun esercizio trovato.'));
        append(list, rest.map(row));
        chips.replaceChildren(
          h('button', { class: 'chip', 'aria-pressed': String(!cat), onClick: () => { cat = ''; draw(); } }, 'Tutti'),
          ...Object.entries(CATEGORIE).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(cat === k), onClick: () => { cat = cat === k ? '' : k; draw(); } }, v)));
      }
      draw();
      return h('div', null, h('h2', null, title), h('div', { class: 'field' }, search), chips, h('div', { style: 'margin-top:10px;max-height:52vh;overflow:auto' }, list),
        h('button', { class: 'btn ghost block', style: 'margin-top:12px', onClick: () => close() }, 'Annulla'));
    }, { onClose: () => { if (!decided) resolve(null); } });
  });
}

export function statTile(value, label) {
  return h('div', { class: 'stat' }, h('b', null, value), h('span', null, label));
}

// Evita di aprire una seconda seduta mentre ce n'è già una in corso: propone di riprendere quella.
export async function conControlloSeduta(ctx, avvia) {
  const running = await ctx.repo.inProgress();
  if (!running) return avvia();
  return openSheet((close) => h('div', null, h('h2', null, 'Hai già una seduta in corso'),
    h('p', { class: 'muted' }, `«${running.name}» del ${formatDate(running.date)} non è ancora chiusa.`),
    h('div', { class: 'stack', style: 'margin-top:14px' },
      h('button', { class: 'btn primary block', onClick: () => { close(); ctx.go(`#/seduta/${running.id}`); } }, 'Riprendi quella'),
      h('button', { class: 'btn block', onClick: () => { close(); avvia(); } }, 'Inizia una nuova (l\'altra resta aperta)'),
      h('button', { class: 'btn ghost block', onClick: () => close() }, 'Annulla'))));
}
