// Test atletici: registrazione, storico e confronto (solo tra risultati omogenei).
import { numeroIt } from '../core/calc.js';
import { h, icon, page, section, list, cell, empty, openSheet, sheetBar, askConfirm, toast, groupF, navButton } from './kit.js';
import { replace } from './dom.js';
import { groupSeries, seriesKey, seriesOf, bestOf, lastChange, formatTestValue, STRUMENTI_TEST, metodoTest, nomeMetodo, stessoMetodo } from '../core/testAtletici.js';
import { formatDate, formatShort, dateStr } from '../core/dates.js';
import { lineChart, sparkline, sommarioVariazione } from './chart.js';
import { progressiTabs } from './progressi.js';
import { analisi, inAnalisi } from './prestazione.js';
import { undoToast } from './comuni.js';
import { pickExercise } from './elencoEsercizi.js';
import { p } from '../core/parametri.js';
import { pesiDaStorico } from '../core/prestazione.js';

const sideLabel = (s) => (s === 'dx' ? 'destra' : s === 'sx' ? 'sinistra' : '');

function seriesTitle(r, type, exMap) {
  const parts = [type?.breve || type?.label || r.typeId];
  if (r.exerciseId) parts.push(`${exMap.get(r.exerciseId)?.name || r.exerciseId}${r.reps ? ` × ${r.reps}` : ''}`);
  if (r.side) parts.push(`gamba ${sideLabel(r.side)}`);
  return parts.join(' · ');
}

const deltaEl = (ch, type) => {
  if (!ch) return null;
  if (ch.protocolDiffers) return h('span', { class: 'foot' }, ch.metodoMancante ? 'Metodo da confermare' : 'Metodo diverso');
  const cls = ch.improved == null ? 'flat' : ch.improved ? 'up' : 'down';
  const s = `${ch.delta > 0 ? '+' : ''}${formatTestValue(ch.delta, type).replace(/^-?/, ch.delta < 0 ? '−' : '')}`;
  return h('span', { class: `delta ${cls}`, title: ch.protocolDiffers ? 'Protocollo diverso dal precedente' : null }, ch.protocolDiffers ? '≠ ' : '', s);
};

// Modulo di registrazione (anche da altre schermate). opts: {typeId, date, onSaved}
export async function openTestForm(ctx, opts = {}) {
  const { repo } = ctx;
  const types = await repo.testTypes();
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const all = await repo.listTests();
  const d = { typeId: opts.typeId || types[0].id, date: opts.date || dateStr(), value: null, protocol: '', instrument: '', note: '', side: opts.side || null, exerciseId: opts.exerciseId || null, reps: opts.reps ?? null, ...(opts.edit || {}) };
  // nella giornata dei test il metodo (protocollo e strumento) è quello dell'ultima volta: non si riscrive a ogni prova
  if (opts.riusaMetodo) {
    const prima = all.find((r) => seriesKey(r) === seriesKey(d) && metodoTest(r));
    if (prima) { d.protocol = d.protocol || prima.protocol || ''; d.instrument = d.instrument || prima.instrument || ''; }
  }
  let salvato = false;
  openSheet((close, cancel) => {
    const body = h('div');
    const err = h('div');
    const draw = () => {
      const t = types.find((x) => x.id === d.typeId);
      const prev = all.find((r) => r.id !== d.id && seriesKey(r) === seriesKey(d) && metodoTest(r));
      const protocollo = h('input', { type: 'text', value: d.protocol, placeholder: 'Per esempio: 3 prove, stessa linea di partenza', onInput: (e) => { d.protocol = e.target.value; } });
      const strumento = h('select', { onChange: (e) => { d.instrument = e.target.value; } },
        h('option', { value: '' }, 'Non indicato'),
        Object.entries(STRUMENTI_TEST).map(([v, nome]) => h('option', { value: v, selected: d.instrument === v }, nome)));
      replace(body,
        h('label', { class: 'field' }, h('span', null, 'Test'), h('select', { 'aria-label': 'Test', onChange: (e) => {
          if (e.target.value === '__nuovo') { newType(); return; }
          d.typeId = e.target.value; d.side = null; d.exerciseId = null; d.reps = null; d.protocol = ''; d.instrument = ''; draw();
        } }, types.map((x) => h('option', { value: x.id, selected: x.id === d.typeId }, x.label)), h('option', { value: '__nuovo' }, 'Nuovo tipo di test…'))),
        h('div', { class: 'grid2' },
          h('label', { class: 'field' }, h('span', null, 'Data'), h('input', { type: 'date', value: d.date, max: dateStr(), onInput: (e) => { d.date = e.target.value; } })),
          h('label', { class: 'field' }, h('span', null, `Risultato (${t.unit})`), h('input', { type: 'text', inputmode: 'decimal', value: numeroIt(d.value), placeholder: t.unit, autofocus: true, onInput: (e) => { const v = Number(e.target.value.trim().replace(',', '.')); d.value = Number.isFinite(v) ? v : null; } }))),
        t.sided ? h('div', null, h('div', { class: 'flabel' }, 'Lato'), h('div', { class: 'chips' }, [['dx', 'Destra'], ['sx', 'Sinistra']].map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(d.side === k), onClick: () => { d.side = k; draw(); } }, l)))) : null,
        t.needsExercise ? h('div', { class: t.needsReps ? 'grid2' : '' },
          h('div', { class: 'field' }, h('span', null, 'Esercizio'), h('button', { class: 'btn gray block', style: 'justify-content:flex-start', onClick: async () => { const ex = await pickExercise(repo, { title: 'Esercizio della prova' }); if (ex) { exMap.set(ex.id, ex); d.exerciseId = ex.id; d.protocol = ''; d.instrument = ''; draw(); } } }, d.exerciseId ? exMap.get(d.exerciseId)?.name : 'Scegli…')),
          t.needsReps ? h('label', { class: 'field' }, h('span', null, 'Ripetizioni'), h('input', { type: 'text', inputmode: 'numeric', value: d.reps ?? '', placeholder: 'es. 5', onInput: (e) => { const v = Number(e.target.value.trim()); d.reps = Number.isFinite(v) ? v : null; } })) : null) : null,
        t.unit === 's' || t.id === 'cmj' ? h('label', { class: 'field' }, h('span', null, 'Strumento'), strumento) : null,
        h('label', { class: 'field' }, h('span', null, 'Protocollo (come l\'hai misurato)'), protocollo,
          h('small', null, t.hint || 'Si confrontano bene solo risultati misurati nello stesso modo.')),
        prev ? h('button', { type: 'button', class: 'btn gray sm mb-2', onClick: () => {
          d.protocol = prev.protocol || ''; d.instrument = prev.instrument || '';
          protocollo.value = d.protocol; strumento.value = d.instrument;
        } }, 'Riusa il metodo precedente') : null,
        h('label', { class: 'field' }, h('span', null, 'Note'), h('input', { type: 'text', value: d.note, placeholder: 'Condizioni, superficie, sensazioni', onInput: (e) => { d.note = e.target.value; } })));
    };
    async function newType() {
      close();
      openSheet((c2) => {
        const n = { label: '', unit: '', better: 'higher', sided: false };
        const e2 = h('p', { class: 'foot', style: 'color:var(--danger);min-height:18px' });
        return h('div', null, sheetBar('Nuovo tipo di test', { onCancel: () => c2(), doneLabel: 'Crea', onDone: async () => {
          if (!n.label.trim() || !n.unit.trim()) { e2.textContent = 'Servono nome e unità.'; return; }
          const ct = await repo.saveCustomTestType(n);
          c2(); openTestForm(ctx, { ...opts, typeId: ct.id });
        } }),
        h('label', { class: 'field' }, h('span', null, 'Nome'), h('input', { type: 'text', placeholder: 'Per esempio: Yo-yo test', onInput: (e) => { n.label = e.target.value; } })),
        h('label', { class: 'field' }, h('span', null, 'Unità'), h('input', { type: 'text', placeholder: 'cm, s, m, kg, livello…', onInput: (e) => { n.unit = e.target.value; } })),
        h('div', { class: 'flabel' }, 'Risultato migliore quando è'),
        (() => { const c = h('div', { class: 'chips' }); const dr = () => c.replaceChildren(...[['higher', 'Più alto'], ['lower', 'Più basso']].map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(n.better === k), onClick: () => { n.better = k; dr(); } }, l))); dr(); return c; })(),
        h('div', { class: 'checks mt-2' }, h('label', null, h('input', { type: 'checkbox', onChange: (e) => { n.sided = e.target.checked; } }), 'Si misura per lato (Dx/Sx)')), e2);
      }, { label: 'Nuovo tipo di test' });
    }
    draw();
    const save = async () => {
      try {
        const rec = await repo.saveTest({ ...d, protocol: d.protocol.trim(), note: d.note.trim() });
        salvato = true;
        close();
        toast(opts.edit ? 'Risultato aggiornato' : 'Risultato salvato');
        opts.onSaved?.(rec);
      } catch (e) { replace(err, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, (e.errors || [e.message]).join(' ')))); }
    };
    return h('div', null, sheetBar(opts.edit ? 'Modifica risultato' : 'Nuovo risultato', { onCancel: cancel, onDone: save, doneLabel: 'Salva' }), err, body);
  }, { label: 'Registra un test', guard: true, onClose: () => { if (!salvato) opts.onChiuso?.(); } });
}

// Giornata dei test: si scelgono i test da fare e li si registra uno dopo l'altro, con il metodo dell'ultima volta e un recupero tra le prove.
// Non cambia i dati: ogni risultato è un test normale, che si confronta solo con i propri simili (stesso test, lato e metodo).
export async function giornataTest(ctx) {
  const { repo } = ctx;
  const [types, tests] = await Promise.all([repo.testTypes(), repo.listTests()]);
  const ultimaVolta = new Map();
  for (const t of tests) if (!ultimaVolta.has(t.typeId) || t.date > ultimaVolta.get(t.typeId)) ultimaVolta.set(t.typeId, t.date);
  // si propongono per primi i test già fatti (dal più recente), poi gli altri
  const ordinati = [...types].sort((a, b) => (ultimaVolta.get(b.id) || '').localeCompare(ultimaVolta.get(a.id) || '') || a.label.localeCompare(b.label, 'it'));
  const scelti = new Set(ordinati.filter((t) => ultimaVolta.has(t.id)).slice(0, 4).map((t) => t.id));
  openSheet((close) => {
    const righe = h('div');
    const disegna = () => replace(righe, list(...ordinati.map((t) => h('label', { class: 'cell' },
      h('div', { class: 'grow' }, h('div', { class: 't' }, t.label), h('div', { class: 's' }, ultimaVolta.has(t.id) ? `Ultima volta ${formatDate(ultimaVolta.get(t.id))}` : 'Mai registrato')),
      h('input', { type: 'checkbox', checked: scelti.has(t.id), 'aria-label': t.label, onChange: (e) => { if (e.target.checked) scelti.add(t.id); else scelti.delete(t.id); } })))));
    disegna();
    return h('div', null, sheetBar('Giornata dei test', { onCancel: () => close(), doneLabel: 'Inizia', onDone: () => { const coda = ordinati.filter((t) => scelti.has(t.id)).map((t) => t.id); if (!coda.length) { toast('Scegli almeno un test'); return; } close(); eseguiCoda(ctx, coda); } }),
      h('p', { class: 'foot mb-3' }, 'Scegli i test da fare oggi: li registri uno dopo l\'altro, con lo stesso metodo dell\'ultima volta e un recupero tra le prove.'),
      righe);
  }, { label: 'Giornata dei test' });
}

function eseguiCoda(ctx, coda, i = 0) {
  if (i >= coda.length) { toast('Giornata dei test completata'); ctx.render(); return; }
  openTestForm(ctx, {
    typeId: coda[i], riusaMetodo: true,
    onSaved: () => {
      if (i + 1 >= coda.length) { eseguiCoda(ctx, coda, i + 1); return; }
      attesaProssimo(ctx, coda, i + 1);
    },
    onChiuso: () => ctx.render(),
  });
}

// Recupero tra una prova e l'altra: conto alla rovescia dagli orari, «Pronto» passa subito al test seguente.
function attesaProssimo(ctx, coda, i) {
  const fine = Date.now() + p('test.recuperoTraProveSec') * 1000;
  let tick = null;
  ctx.repo.testTypes().then((types) => {
    const nome = types.find((t) => t.id === coda[i])?.label || 'il prossimo test';
    openSheet((close) => {
      const tempo = h('div', { class: 'num fs-large fw-7', role: 'timer' });
      const agg = () => { const s = Math.max(0, Math.ceil((fine - Date.now()) / 1000)); tempo.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
      agg(); tick = setInterval(agg, 500);
      return h('div', { class: 'stack' }, h('h2', null, 'Recupera'), tempo,
        h('p', { class: 'muted' }, `Prossimo test: ${nome}. Il recupero giusto cambia da test a test: quando sei pronto, vai.`),
        h('button', { class: 'btn primary block', onClick: () => { close(); clearInterval(tick); eseguiCoda(ctx, coda, i); } }, 'Pronto'),
        h('button', { class: 'btn plain block', onClick: () => { close(); clearInterval(tick); ctx.render(); } }, 'Fermati qui'));
    }, { label: 'Recupero tra i test', onClose: () => clearInterval(tick) });
  });
}

export async function elenco(ctx, params) {
  const { repo } = ctx;
  const [tests, types, exercises] = await Promise.all([repo.listTests(), repo.testTypes(), repo.listExercises({ withArchived: true })]);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const tmap = new Map(types.map((t) => [t.id, t]));
  // un solo comando per registrare un risultato: il pulsante qui sotto (niente «+» in alto che fa la stessa cosa)
  const root = page({ title: 'Progressi' }, progressiTabs('t'));
  const groups = groupSeries(tests);
  root.append(h('button', { class: 'btn primary block', onClick: () => openTestForm(ctx, { onSaved: () => ctx.render() }) }, icon('piu'), 'Registra un risultato'),
    // (0.42.0) un comando che si riconosce: riga con icona e freccia, non una scritta colorata sotto il pulsante
    h('div', { class: 'list mt-3' }, cell({ icon: 'cronometro', tint: 't-test', title: 'Giornata dei test', sub: 'Più prove di seguito, con il recupero tra una e l\'altra', onClick: () => giornataTest(ctx) })));
  // in testa ai test: «Sto diventando un atleta migliore?», costruito proprio sui test, con il periodo da scegliere (0.36.0: una sola pagina, prima c'era anche «Atleta»)
  if (tests.length) root.append(h('div', { class: 'sec' }, h('div', { class: 'group-h' }, 'Sto diventando un atleta migliore?'), h('div', { class: 'mt-2' }, ...(await analisi(ctx, params?.query)))));
  // (0.42.0) qui sotto solo i test che l'analisi per capacità non mostra già (i test tuoi senza capacità): prima ogni test compariva due volte
  const altri = [...groups].filter(([, s]) => !inAnalisi(s[0].typeId));
  if (altri.length) {
    root.append(section('Altri test', { info: 'La variazione confronta l\'ultimo risultato con il precedente. «≠» indica un protocollo diverso: confronto poco affidabile.' }, list(...altri.sort((a, b) => b[1][b[1].length - 1].date.localeCompare(a[1][a[1].length - 1].date)).map(([key, s]) => {
      const t = tmap.get(s[0].typeId);
      const last = s[s.length - 1];
      const ch = lastChange(s, t?.better);
      return cell({ icon: 'cronometro', tint: 't-test', title: seriesTitle(last, t, exMap), sub: `${formatTestValue(last.value, t)} · ${formatDate(last.date)} · ${s.length} ${s.length === 1 ? 'misura' : 'misure'}`,
        href: `#/progressi/test/${encodeURIComponent(key)}`, right: h('span', { class: 'row gap-2' }, s.filter((r) => stessoMetodo(r, last)).length >= 2 ? sparkline(s.filter((r) => stessoMetodo(r, last)).map((r) => r.value)) : null, deltaEl(ch, t)) });
    })), ));
  } else if (!groups.size) {
    root.append(h('div', { class: 'card mt-3' }, h('p', null, 'Registra i tuoi test per seguirne l\'andamento nel tempo: salti, sprint, cambi di direzione, prove di forza.'),
      h('p', { class: 'foot mt-2' }, 'Indica sempre come li misuri: risultati raccolti in modi diversi non si confrontano.')));
  }
  // peso corporeo nel tempo: solo i valori scritti nel Profilo (con la loro data), nessuna stima; serve per leggere i test rispetto al peso
  const pesi = pesiDaStorico(await repo.profileHistory(), (await repo.getProfile()).pesoKg).punti;
  const pesiPunti = pesi.filter((x, i) => pesi.findIndex((y) => y.date === x.date) === i).map((x) => ({ date: x.date, label: formatShort(x.date), y: x.kg }));
  const graficoPeso = pesiPunti.length >= 3 ? lineChart(pesiPunti, { unit: 'kg', color: 'var(--c-test)', summary: { k: 'Ultimo', v: String(pesiPunti[pesiPunti.length - 1].y).replace('.', ','), unit: 'kg', d: formatDate(pesiPunti[pesiPunti.length - 1].date) } }) : null;
  if (graficoPeso) root.append(section('Peso corporeo', { info: 'I valori che scrivi nel Profilo, con la data in cui li hai cambiati. Servono a leggere i test rispetto al peso.' }, h('div', { class: 'card' }, graficoPeso)));
  // l'elenco dei test che si possono registrare sta chiuso: in cima c'è già «Registra un risultato»
  const disponibili = h('div', { hidden: true }, list(...types.map((t) => cell({ icon: 'cronometro', tint: 't-test', title: t.label, sub: `${t.unit} · ${t.better === 'lower' ? 'meno è meglio' : 'più è meglio'}${t.sided ? ' · per lato' : ''}${t.custom ? ' · tuo' : ''}`, onClick: () => openTestForm(ctx, { typeId: t.id, onSaved: () => ctx.render() }) }))), groupF('Tocca un test per registrarne subito un risultato.'));
  const freccia = h('span', { class: 'acc' }, icon('avanti', 'chev'));
  const apri = h('button', { class: 'cell', 'aria-expanded': 'false', onClick: () => {
    disponibili.hidden = !disponibili.hidden;
    apri.setAttribute('aria-expanded', String(!disponibili.hidden));
    freccia.replaceChildren(icon(disponibili.hidden ? 'avanti' : 'giu', 'chev'));
  } }, h('div', { class: 'grow' }, h('div', { class: 't' }, 'Test disponibili'), h('div', { class: 's' }, `${types.length} test da registrare`)), freccia);
  root.append(h('div', { class: 'sec' }, h('div', { class: 'list' }, apri), h('div', { class: 'mt-3' }, disponibili)));
  if (params?.query?.get('nuovo')) requestAnimationFrame(() => openTestForm(ctx, { date: params.query.get('data') || undefined, onSaved: () => { history.replaceState(null, '', '#/progressi/test'); ctx.render(); } }));
  return root;
}

export async function serie(ctx, { chiave }) {
  const { repo } = ctx;
  const [tests, types, exercises] = await Promise.all([repo.listTests(), repo.testTypes(), repo.listExercises({ withArchived: true })]);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const s = seriesOf(tests, chiave);
  if (!s.length) return page({ title: 'Test', back: { href: '#/progressi/test', label: 'Progressi' } }, empty('cronometro', 'Nessun risultato', 'Questo test non ha più risultati.'));
  const t = types.find((x) => x.id === s[0].typeId);
  const last = s.at(-1);
  const compatibili = s.filter((r) => stessoMetodo(r, last));
  const best = bestOf(compatibili, t?.better);
  const ch = lastChange(compatibili, t?.better);
  const root = page({ title: seriesTitle(last, t, exMap), sub: t?.better === 'lower' ? 'Meno è meglio' : 'Più è meglio', back: { href: '#/progressi/test', label: 'Progressi' },
    actions: [navButton('piu', { label: 'Nuovo risultato', onClick: () => openTestForm(ctx, { typeId: last.typeId, side: last.side, exerciseId: last.exerciseId, reps: last.reps, onSaved: () => ctx.render() }) })] });
  root.append(h('div', { class: 'grid2' },
    best ? h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Migliore con questo metodo'), h('div', { class: 'mid' }, formatTestValue(best.value, t)), h('div', { class: 'foot' }, formatDate(best.date))) : null,
    h('div', { class: 'card' }, h('div', { class: 'foot' }, 'Ultimo'), h('div', { class: 'mid' }, formatTestValue(last.value, t)), h('div', { class: 'foot' }, formatDate(last.date), ' ', deltaEl(ch, t)))));
  if (compatibili.length !== s.length) root.append(h('div', { class: 'notice warn mt-3' }, icon('attenzione'), h('div', null, 'Il grafico e il record usano il metodo dell’ultimo test. Tutti i risultati sono nello storico qui sotto.')));
  const pts = compatibili.map((r) => ({ date: r.date, label: formatShort(r.date), y: r.value, detail: r.protocol || '' }));
  const chart = lineChart(pts, { unit: t?.unit || '', color: 'var(--c-test)', summary: sommarioVariazione(pts, { unit: t?.unit || '', fmt: (v) => formatTestValue(v, t).replace(` ${t?.unit}`, '') }) }); // l'ultimo è già nella card sopra
  root.append(section('Andamento', {}, h('div', { class: 'card' }, chart || h('p', { class: 'muted small' }, `Servono almeno 3 misure in giorni diversi per mostrare un andamento (finora ${new Set(compatibili.map((r) => r.date)).size}).`))));
  root.append(section('Risultati', {}, list(...[...s].reverse().map((r) => cell({ title: formatTestValue(r.value, t), sub: [formatDate(r.date), nomeMetodo(r), r.note].filter(Boolean).join(' · '), onClick: async () => {
    const { chooseAction } = await import('./kit.js');
    const v = await chooseAction(`${formatTestValue(r.value, t)} · ${formatDate(r.date)}`, [{ label: 'Modifica', value: 'edit', icon: 'matita' }, { label: 'Elimina', value: 'del', icon: 'cestino', danger: true }]);
    if (v === 'edit') openTestForm(ctx, { edit: r, onSaved: () => ctx.render() });
    if (v === 'del' && (await askConfirm({ title: 'Eliminare il risultato?', text: 'Potrai annullare subito dopo.', ok: 'Elimina', danger: true }))) {
      await repo.deleteTest(r.id);
      ctx.render();
      undoToast('Risultato eliminato', async () => { await repo.restoreTest(r.id); ctx.render(); });
    }
  } })))));
  return root;
}
