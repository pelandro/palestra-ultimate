// Progressi: riepilogo, storico delle sedute e andamento per esercizio.
// Non si disegnano trend con pochi dati: l'app dice chiaramente quando mancano misurazioni.
import { h, icon, badge, empty, topBar } from './kit.js';
import { replace } from './dom.js';
import { weeklySummary, workoutSummary, exerciseHistory, personalRecords, enoughForTrend, kgFmt, isCounted } from '../core/calc.js';
import { CATEGORIE } from '../core/catalog.js';
import { formatDate, addDays, dateStr, weekStart, monthKey, nomeMese, parseDate } from '../core/dates.js';
import { lineChart, weekBars } from './chart.js';
import { statTile, setText } from './comuni.js';

function tabs(active) {
  return h('nav', { class: 'seg', 'aria-label': 'Sezioni dei progressi' },
    [['progressi', 'Riepilogo', '#/progressi'], ['storico', 'Storico', '#/progressi/storico'], ['esercizi', 'Esercizi', '#/progressi/esercizi']]
      .map(([k, label, href]) => h('a', { href, 'aria-current': String(k === active) }, label)));
}

export async function riepilogo(ctx) {
  const { repo } = ctx;
  const workouts = await repo.listWorkouts();
  const root = h('div', null, topBar('Progressi'), tabs('progressi'));
  const done = workouts.filter(isCounted);
  if (!workouts.length) {
    root.append(empty('progressi', 'Ancora nessun dato', 'Dopo le prime sedute qui compariranno frequenza, volume e andamento dei carichi.', h('a', { class: 'btn primary', href: '#/oggi' }, 'Vai a Oggi')));
    return root;
  }
  let range = 8; // settimane
  const box = h('div');
  const chips = h('div', { class: 'chips', style: 'margin-bottom:12px' });
  function draw() {
    const from = addDays(weekStart(dateStr()), -(range - 1) * 7);
    const inRange = workouts.filter((w) => w.date >= from);
    const weeks = weeklySummary(inRange);
    // riempie le settimane senza sedute, così il grafico mostra anche i vuoti
    const full = [];
    for (let i = 0; i < range; i++) {
      const k = addDays(from, i * 7);
      full.push(weeks.find((x) => x.week === k) || { week: k, completed: 0, partial: 0, skipped: 0, sets: 0, volume: 0 });
    }
    const counted = inRange.filter(isCounted);
    const tot = counted.reduce((a, w) => { const s = workoutSummary(w); return { sets: a.sets + s.sets, vol: a.vol + s.volume }; }, { sets: 0, vol: 0 });
    const skipped = inRange.filter((w) => w.status === 'saltata').length;
    replace(chips, ...[[4, '4 settimane'], [8, '8 settimane'], [26, '6 mesi']].map(([n, l]) => h('button', { class: 'chip', 'aria-pressed': String(range === n), onClick: () => { range = n; draw(); } }, l)));
    replace(box,
      h('div', { class: 'stats' }, statTile(String(counted.length), counted.length === 1 ? 'seduta svolta' : 'sedute svolte'), statTile(String(tot.sets), 'serie'), statTile(tot.vol >= 1000 ? `${kgFmt(Math.round(tot.vol / 100) / 10)} t` : `${Math.round(tot.vol)}`, tot.vol >= 1000 ? 'volume' : 'volume (kg)')),
      h('div', { class: 'eyebrow' }, 'Sedute per settimana'),
      h('div', { class: 'card' }, weekBars(full) || h('p', { class: 'muted' }, 'Nessuna seduta in questo periodo.'),
        h('div', { class: 'legend' }, h('span', null, h('span', { class: 'badge completata' }, 'Completate')), h('span', null, h('span', { class: 'badge parziale' }, 'Parziali')), h('span', null, h('span', { class: 'badge saltata' }, 'Saltate')))),
      skipped ? h('p', { class: 'muted small', style: 'margin-top:8px' }, `${skipped} ${skipped === 1 ? 'seduta saltata' : 'sedute saltate'} nel periodo: non contano come lavoro svolto.`) : null,
      done.length < 3 ? h('p', { class: 'muted small', style: 'margin-top:8px' }, 'Con poche sedute i numeri sono ancora indicativi.') : null);
  }
  draw();
  root.append(chips, box, h('div', { class: 'eyebrow' }, 'Per esercizio'), h('a', { class: 'btn block', href: '#/progressi/esercizi' }, icon('progressi'), 'Andamento di carichi e ripetizioni'));
  return root;
}

export async function storico(ctx) {
  const { repo } = ctx;
  const workouts = await repo.listWorkouts();
  const root = h('div', null, topBar('Progressi'), tabs('storico'));
  if (!workouts.length) return (root.append(empty('progressi', 'Storico vuoto', 'Le sedute che registri compariranno qui.')), root);
  let month = '';
  let list = null;
  for (const w of workouts) {
    const m = monthKey(w.date);
    if (m !== month) {
      month = m;
      const d = parseDate(w.date);
      root.append(h('div', { class: 'eyebrow' }, `${nomeMese(d.getMonth())} ${d.getFullYear()}`));
      list = h('div', { class: 'list' });
      root.append(list);
    }
    const s = workoutSummary(w);
    list.append(h('a', { class: 'item', href: `#/seduta/${w.id}` },
      h('div', { class: 'grow' }, h('div', { class: 't' }, w.name), h('div', { class: 'muted small' }, `${formatDate(w.date)}${isCounted(w) ? ` · ${s.sets} serie${s.volume ? ` · ${Math.round(s.volume)} kg` : ''}` : ''}`)), badge(w.status)));
  }
  return root;
}

export async function elencoEsercizi(ctx) {
  const { repo } = ctx;
  const [workouts, exercises] = await Promise.all([repo.listWorkouts(), repo.listExercises({ withArchived: true })]);
  const root = h('div', null, topBar('Progressi'), tabs('esercizi'));
  const rows = exercises.map((e) => ({ e, hist: exerciseHistory(workouts, e.id) })).filter((r) => r.hist.length);
  if (!rows.length) return (root.append(empty('progressi', 'Nessun esercizio svolto', 'Dopo la prima seduta potrai vedere qui carichi, ripetizioni e record di ogni esercizio.')), root);
  let cat = '';
  const chips = h('div', { class: 'chips', style: 'margin-bottom:12px' });
  const box = h('div', { class: 'list' });
  const draw = () => {
    replace(chips, h('button', { class: 'chip', 'aria-pressed': String(!cat), onClick: () => { cat = ''; draw(); } }, 'Tutti'),
      ...Object.entries(CATEGORIE).filter(([k]) => rows.some((r) => r.e.categoria === k)).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(cat === k), onClick: () => { cat = cat === k ? '' : k; draw(); } }, v)));
    replace(box, ...rows.filter((r) => !cat || r.e.categoria === cat).sort((a, b) => b.hist.length - a.hist.length).map(({ e, hist }) => h('a', { class: 'item', href: `#/progressi/esercizio/${e.id}` },
      h('div', { class: 'grow' }, h('div', { class: 't' }, e.name), h('div', { class: 'muted small' }, `${hist.length} ${hist.length === 1 ? 'seduta' : 'sedute'} · ultima ${formatDate(hist[hist.length - 1].date)}`)), icon('avanti', 'chev'))));
  };
  draw();
  root.append(chips, box);
  return root;
}

export async function esercizio(ctx, { id }) {
  const { repo } = ctx;
  const [workouts, ex] = await Promise.all([repo.listWorkouts(), repo.getExercise(id)]);
  if (!ex) return h('div', null, topBar('Esercizio non trovato', { back: '#/progressi/esercizi' }));
  const hist = exerciseHistory(workouts, id);
  const rec = personalRecords(workouts, id);
  const root = h('div', null, topBar(ex.name, { back: '#/progressi/esercizi', sub: `${hist.length} ${hist.length === 1 ? 'seduta registrata' : 'sedute registrate'}` }));
  if (!hist.length) return (root.append(empty('progressi', 'Nessun dato', 'Non hai ancora svolto questo esercizio.')), root);
  const kg = ex.measure === 'kg_reps' || ex.measure === 'kg_time';

  // record: misurati (veri) e stima del massimale (calcolata, mai presentata come misura)
  const recBox = h('div', { class: 'stack' });
  if (rec.maxLoad) recBox.append(h('div', { class: 'card' }, h('div', { class: 'muted small' }, 'Carico massimo sollevato (misurato)'), h('div', { style: 'font-size:26px;font-weight:800' }, `${kgFmt(rec.maxLoad.load)} kg × ${rec.maxLoad.reps}`), h('div', { class: 'muted small' }, formatDate(rec.maxLoad.date))));
  if (rec.bestE1rm) recBox.append(h('div', { class: 'card' }, h('div', { class: 'row' }, h('span', { class: 'muted small grow' }, 'Massimale stimato (e1RM)'), h('span', { class: 'badge tag' }, 'stima')),
    h('div', { style: 'font-size:26px;font-weight:800' }, `≈ ${kgFmt(rec.bestE1rm.value)} kg`), h('div', { class: 'muted small' }, `Calcolato da ${kgFmt(rec.bestE1rm.load)} kg × ${rec.bestE1rm.reps} il ${formatDate(rec.bestE1rm.date)}. Non è un massimale testato.`)));
  if (rec.maxReps && !kg) recBox.append(h('div', { class: 'card' }, h('div', { class: 'muted small' }, 'Più ripetizioni in una serie'), h('div', { style: 'font-size:26px;font-weight:800' }, String(rec.maxReps.reps)), h('div', { class: 'muted small' }, formatDate(rec.maxReps.date))));
  if (rec.maxDuration) recBox.append(h('div', { class: 'card' }, h('div', { class: 'muted small' }, 'Durata più lunga'), h('div', { style: 'font-size:26px;font-weight:800' }, `${rec.maxDuration.sec} s`), h('div', { class: 'muted small' }, formatDate(rec.maxDuration.date))));
  root.append(recBox);

  const chart = (title, pts, unit) => {
    const svg = lineChart(pts, { unit, label: title });
    return h('div', null, h('div', { class: 'eyebrow' }, title), h('div', { class: 'card' }, svg || h('p', { class: 'muted' }, `Servono almeno 3 sedute in giorni diversi per mostrare un andamento (finora ${new Set(pts.map((p) => p.date)).size}).`)));
  };
  if (kg) {
    root.append(chart('Carico più alto per seduta (kg)', hist.filter((p) => p.topLoad).map((p) => ({ date: p.date, y: p.topLoad })), 'kg'),
      chart('Massimale stimato (e1RM, stima)', hist.filter((p) => p.e1rm).map((p) => ({ date: p.date, y: p.e1rm })), 'kg'),
      chart('Volume per seduta (kg)', hist.filter((p) => p.volume).map((p) => ({ date: p.date, y: Math.round(p.volume) })), 'kg'));
  } else if (ex.measure === 'time') root.append(chart('Durata massima per seduta (s)', hist.filter((p) => p.maxDuration).map((p) => ({ date: p.date, y: p.maxDuration })), 's'));
  else root.append(chart('Ripetizioni totali per seduta', hist.map((p) => ({ date: p.date, y: p.totalReps })), 'rip'));
  const rp = hist.filter((p) => p.rpeAvg);
  if (rp.length) root.append(chart('Sforzo medio (RPE)', rp.map((p) => ({ date: p.date, y: p.rpeAvg })), ''));

  root.append(h('div', { class: 'eyebrow' }, 'Sedute'), h('div', { class: 'list' }, [...hist].reverse().map((p) => h('a', { class: 'item', href: `#/seduta/${p.workoutId}` },
    h('div', { class: 'grow' }, h('div', { class: 't' }, formatDate(p.date)), h('div', { class: 'muted small num' }, p.sets.map((s) => setText(s, ex.measure)).join('  ·  '))), icon('avanti', 'chev')))));
  return root;
}
