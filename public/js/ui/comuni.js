// Componenti condivisi tra le schermate.
import { h, icon, openSheet, append, tile, list, cell, sheetBar, toast, notice } from './kit.js';
import { CATEGORIE, PATTERN, ATTREZZI, LIVELLI, GRUPPI, AMBITI, videoSearchUrl, searchExercises, ruoloDi } from '../core/catalog.js';
import { RUOLI, RUOLI_CONTINUI } from '../core/catalogoNucleo.js';
import { describePlan } from '../core/programs.js';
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
    ex.gruppo ? h('span', { class: 'tag' }, GRUPPI[ex.gruppo] || ex.gruppo) : null,
    h('span', { class: 'tag' }, CATEGORIE[ex.categoria] || ex.categoria),
    h('span', { class: 'tag' }, PATTERN[ex.pattern] || ex.pattern),
    h('span', { class: 'tag' }, ex.laterality === 'unilaterale' ? 'Unilaterale' : 'Bilaterale'),
    h('span', { class: 'tag' }, LIVELLI[ex.level] || ex.level),
    ex.ambito === 'generale' ? h('span', { class: 'tag' }, AMBITI.generale) : null,
    h('span', { class: 'tag', title: RUOLI_CONTINUI.includes(ruoloDi(ex)) ? 'Resta stabile nella scheda: si cambia solo con un motivo' : 'Può variare più liberamente' }, `Ruolo: ${RUOLI[ruoloDi(ex)]}`));
}

// «Come proporlo»: serie, ripetizioni o durata, sforzo e recupero di partenza, con la nota su dove metterlo (orientativo).
export function proposalBlock(ex) {
  if (!ex.proposta) return null;
  const p = ex.proposta;
  return h('div', { class: 'card' },
    h('div', { class: 'fw-6' }, describePlan({ sets: p.sets, repsMin: p.repsMin, repsMax: p.repsMax, durationMin: p.durationMin, durationMax: p.durationMax, rpe: p.rpe, restSec: p.restSec, perLato: ex.laterality === 'unilaterale' }, ex.measure)),
    p.nota ? h('p', { class: 'mt-2', style: 'line-height:1.45' }, p.nota) : null,
    h('p', { class: 'foot mt-2' }, p.fonte === 'documento'
      ? 'Valori di partenza dentro una fascia riportata dal documento di partenza (il punto è citato nella nota). Sono orientativi: li adatti tu (o chi ti segue) a livello, obiettivo e fase.'
      : 'Valori di partenza scelti dall\'app: il documento di partenza non dà una fascia per questo esercizio. Li adatti tu (o chi ti segue) a livello, obiettivo e fase.'));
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
  return text ? h('div', null, h('div', { class: 'group-h ml-0' }, title), h('p', { style: 'line-height:1.45' }, text)) : null;
}

export function exerciseInfoBody(ex) {
  return h('div', null,
    tagsFor(ex),
    ex.equipment?.length ? h('p', { class: 'foot mt-3' }, `Attrezzatura: ${equipmentText(ex)}`) : null,
    ex.muscoli ? line('Muscoli coinvolti', ex.muscoli) : null,
    line('Come si esegue', ex.instructions),
    line('Errori comuni', ex.errors),
    line('Quando fermarsi', ex.stop),
    ex.proposta ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Come proporlo'), proposalBlock(ex)) : null,
    ex.caution ? h('div', { class: 'notice warn mt-4' }, icon('attenzione'), h('div', null, ex.caution)) : null,
    ex.userNote ? line('La tua nota', ex.userNote) : null,
    h('div', { class: 'group-h ml-0' }, 'Video'),
    videoBlock(ex));
}

export function showExercise(ex) {
  openSheet((close) => h('div', null,
    sheetBar(ex.name, { onDone: () => close(), doneLabel: 'Fine' }),
    exerciseInfoBody(ex),
    h('a', { class: 'btn block gray mt-4', href: `#/esercizi/${ex.id}`, onClick: () => close() }, 'Scheda completa dell\'esercizio')), { label: ex.name });
}

// Selettore di esercizio. `prefer`: ID suggeriti mostrati per primi (per esempio gli equivalenti).
export function pickExercise(repo, { title = 'Scegli esercizio', prefer = [], exclude = [] } = {}) {
  return new Promise(async (resolve) => {
    const all = (await repo.listExercises()).filter((e) => !exclude.includes(e.id));
    let query = '';
    let cat = '';
    let grp = '';
    let decided = false;
    openSheet((close) => {
      const box = h('div');
      const search = h('input', { type: 'search', enterkeyhint: 'search', autocapitalize: 'off', autocorrect: 'off', autocomplete: 'off', spellcheck: 'false', placeholder: 'Cerca per nome, muscolo (schiena, bicipiti…), movimento', 'aria-label': 'Cerca esercizio', onInput: (e) => { query = e.target.value; draw(); } });
      const chips = h('div', { class: 'chips' });
      const chipsGrp = h('div', { class: 'chips' });
      const choose = (e) => { decided = true; resolve(e); close(); };
      const row = (e) => cell({ icon: CAT_ICON[e.categoria] || 'schede', tint: 't-gym', title: e.name, sub: `${GRUPPI[e.gruppo] || CATEGORIE[e.categoria]} · ${PATTERN[e.pattern]}${e.source === 'personale' ? ' · tuo' : ''}`, onClick: () => choose(e) });
      function draw() {
        let items = searchExercises(all, query);
        if (cat) items = items.filter((e) => e.categoria === cat);
        if (grp) items = items.filter((e) => e.gruppo === grp);
        const sug = !query && !cat && !grp ? items.filter((e) => prefer.includes(e.id)) : [];
        const rest = items.filter((e) => !sug.includes(e));
        box.replaceChildren();
        if (sug.length) append(box, [h('div', { class: 'group-h' }, 'Equivalenti e alternative'), list(...sug.map(row)), h('div', { class: 'group-h' }, 'Tutti gli esercizi')]);
        if (!items.length) box.append(h('p', { class: 'muted', style: 'text-align:center;padding:var(--sp-5)' }, 'Nessun esercizio trovato.'));
        else box.append(list(...rest.map(row)));
        chipsGrp.replaceChildren(
          h('button', { class: 'chip', 'aria-pressed': String(!grp), onClick: () => { grp = ''; draw(); } }, 'Tutti i muscoli'),
          ...Object.entries(GRUPPI).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(grp === k), onClick: () => { grp = grp === k ? '' : k; draw(); } }, v)));
        chips.replaceChildren(
          h('button', { class: 'chip', 'aria-pressed': String(!cat), onClick: () => { cat = ''; draw(); } }, 'Tutti'),
          ...Object.entries(CATEGORIE).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(cat === k), onClick: () => { cat = cat === k ? '' : k; draw(); } }, v)));
      }
      draw();
      return h('div', null, sheetBar(title, { onCancel: () => close() }), h('div', { class: 'field' }, search), chipsGrp, chips, box);
    }, { onClose: () => { if (!decided) resolve(null); }, label: title });
  });
}

export function statTile(value, label, { unit, icon: ic, tint } = {}) {
  return h('div', { class: 'card' },
    ic ? h('div', { class: `card-h ${tint || ''}` }, icon(ic), h('span', null, label)) : h('div', { class: 'foot mb-1' }, label),
    h('div', { class: 'mid' }, value, unit ? h('small', { class: 'muted fs-sub ml-1' }, unit) : null));
}

// Evita di aprire una seconda seduta mentre ce n'è già una in corso: propone di riprendere quella.
export async function conControlloSeduta(ctx, avvia) {
  const running = await ctx.repo.inProgress();
  if (!running) return avvia();
  return openSheet((close) => h('div', null, h('h2', null, 'Hai già una seduta in corso'),
    h('p', { class: 'muted mb-4' }, `«${running.name}» del ${formatDate(running.date)} non è ancora chiusa.`),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary block', onClick: () => { close(); ctx.go(`#/seduta/${running.id}`); } }, 'Riprendi quella'),
      h('button', { class: 'btn gray block', onClick: () => { close(); avvia(); } }, 'Inizia una nuova (l\'altra resta aperta)'),
      h('button', { class: 'btn plain block', onClick: () => close() }, 'Annulla'))));
}

export function undoToast(msg, fn) {
  toast(msg, { action: { label: 'Annulla', fn } });
}

export { tile };

// Avviso della fase del calendario. Le indicazioni di core/fase.js cominciano già con il loro titolo («Settimana di gara: …»):
// se è così si usa quello, senza ripeterlo. `breve`: in seduta si legge solo la prima frase, il resto dietro «Dettagli»,
// così l'avviso non spinge in basso gli esercizi durante l'allenamento.
export function avvisoFase(etichetta, testo, { breve = false } = {}) {
  const m = /^([^:.]{2,40}):\s*([\s\S]*)$/.exec(testo || '');
  const titolo = m ? m[1] : etichetta;
  const corpo = m ? m[2] : testo || '';
  if (!breve) return notice('info', h('span', null, h('b', null, titolo), ': ', corpo));
  const fineFrase = corpo.search(/\.\s/);
  const prima = fineFrase >= 0 ? corpo.slice(0, fineFrase + 1) : corpo;
  const resto = fineFrase >= 0 ? corpo.slice(fineFrase + 2) : '';
  const altro = h('span', { hidden: true }, ' ', resto);
  const apri = resto ? h('button', { class: 'btn sm plain pl-0', 'aria-expanded': 'false', onClick: (ev) => {
    altro.hidden = !altro.hidden;
    ev.currentTarget.setAttribute('aria-expanded', String(!altro.hidden));
    ev.currentTarget.textContent = altro.hidden ? 'Dettagli' : 'Meno';
  } }, 'Dettagli') : null;
  return notice('info', h('span', null, h('b', null, titolo), ': ', prima, altro), apri ? h('div', null, apri) : null);
}
