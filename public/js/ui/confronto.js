// Confronto tra due periodi di allenamento (per esempio le ultime 8 settimane e le 8 precedenti).
// Descrive che cosa è cambiato, non perché. La logica è in core/confrontoBlocchi.js.
import { h, page, section, list, cell, segmented, info, notice, empty, elencoConResto, riga } from './kit.js';
import { replace } from './dom.js';
import { confrontaBlocchi, periodiPredefiniti, validaPeriodi, schedeConfrontabili, SETTIMANE_PREDEFINITE } from '../core/confrontoBlocchi.js';
import { adherence } from '../core/pianificazione.js';
import { formatTestValue } from '../core/testAtletici.js';
import { formatShort, dateStr } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { loadData, planFor } from './azioni.js';

const num = (v, dec = 1) => (dec > 1 ? String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',') : kgFmt(Math.round(v * 10 ** dec) / 10 ** dec));
const segno = (d, dec) => (d > 0 ? `+${num(d, dec)}` : d < 0 ? `−${num(Math.abs(d), dec)}` : '0');
const PREDEFINITI = SETTIMANE_PREDEFINITE.map((n) => [String(n), `${n} sett.`]);
const MAX_RIGHE = 3;

// Valori dei due periodi e differenza di una riga. Le quantità sono neutre (più volume non è «meglio»); solo i test hanno un esito.
function cellaRiga(r, tipiTest) {
  const t = r.tipo === 'test' ? tipiTest.find((x) => r.id.startsWith(`test-${x.id}-`)) : null;
  const fmt = (v) => (v == null ? '—' : t ? formatTestValue(v, t) : `${num(v, r.dec ?? 1)}${r.unit ? `${r.unit === '%' ? '' : ' '}${r.unit}` : ''}`);
  if (r.stato !== 'ok') {
    const valori = r.stato === 'nessun-dato' ? 'Nessun dato nei due periodi' : r.a == null && r.b == null ? null : `${fmt(r.a)} → ${fmt(r.b)}`;
    return cell({ title: r.label, sub: [valori, r.stato === 'nessun-dato' ? null : 'non confrontabile', r.nota].filter(Boolean).join(' · '), chevron: false });
  }
  const forma = r.delta > 0 ? '↑ ' : r.delta < 0 ? '↓ ' : '= '; // la freccia segue il numero; il colore dice se in un test è un passo avanti
  const cls = r.esito === 'migliorato' ? 'up' : r.esito === 'peggiorato' ? 'down' : 'flat';
  const diff = r.pct != null ? `${r.pct > 0 ? '+' : r.pct < 0 ? '−' : ''}${num(Math.abs(r.pct))}%` : segno(r.delta, r.dec ?? 1);
  const parole = r.esito === 'migliorato' ? 'Migliorato' : r.esito === 'peggiorato' ? 'Peggiorato' : r.esito === 'stabile' ? 'Stabile' : '';
  // «22,5 → 30,5 kg»: l'unità una volta sola
  const valori = t ? `${formatTestValue(r.a, t).replace(` ${t.unit}`, '')} → ${fmt(r.b)}` : r.a === r.b ? fmt(r.b) : `${num(r.a, r.dec ?? 1)} → ${fmt(r.b)}`;
  return cell({ title: r.label, sub: [valori, r.sub, r.nota].filter(Boolean).join(' · '),
    right: h('span', { class: `delta ${cls}`, title: parole || null, 'aria-label': `${parole ? `${parole}, ` : ''}${diff}` }, forma, diff), chevron: false });
}

export async function view(ctx, { query }) {
  const { repo } = ctx;
  const today = dateStr();
  const [data, exercises, tests, customTypes] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true }), repo.listTests(), repo.testTypes()]);
  const tipiTest = customTypes; // tutti i test: quelli dell'app e i tuoi
  const root = page({ title: 'Confronto', back: { href: '#/progressi', label: 'Progressi' } });

  const hasAny = data.workouts.some((w) => w.status === 'completata' || w.status === 'parziale') || data.events.some((e) => e.status === 'svolto');
  if (!hasAny) {
    root.append(empty('progressi', 'Ancora nessun dato', 'Per confrontare due periodi servono sedute o attività svolte in tutti e due. Dopo qualche settimana di allenamento potrai vedere che cosa è cambiato.', h('a', { class: 'btn primary block', href: '#/oggi' }, 'Vai a Oggi')));
    return root;
  }

  // due schede (0.66): ognuna con le sue sedute; di partenza la più recente contro quella prima, o quella da cui si arriva
  const schede = schedeConfrontabili(data.programs, data.workouts, today);
  const conSchede = schede.length > 1;
  const una = schede.find((x) => x.programId === query?.get('s')) || schede[0];
  const scelte = conSchede ? { b: una, a: schede.find((x) => x !== una) } : null;

  // scelta dei periodi: ultime N settimane contro le N precedenti, oppure date a scelta
  let modo = conSchede && query?.has('s') ? 'schede' : query?.get('a1') ? 'custom' : SETTIMANE_PREDEFINITE.includes(Number(query?.get('n'))) ? String(Number(query.get('n'))) : '8';
  const custom = { a: { from: query?.get('a1') || '', to: query?.get('a2') || '' }, b: { from: query?.get('b1') || '', to: query?.get('b2') || '' } };
  const pre = periodiPredefiniti(today, 8);
  if (!custom.a.from) { custom.a = { ...pre.a }; custom.b = { ...pre.b }; }

  const corpo = h('div');
  const pannelloDate = h('div', { class: 'card mb-3', hidden: modo !== 'custom' });
  const errore = h('p', { class: 'foot', role: 'alert', style: 'color:var(--danger);min-height:18px' });
  const campo = (etichetta, r, k) => h('label', { class: 'field' }, h('span', null, etichetta), h('input', { type: 'date', value: r[k], max: today, onChange: (e) => { r[k] = e.target.value; } }));
  replace(pannelloDate,
    h('div', { class: 'flabel ml-0' }, 'Periodo A (di partenza)'), h('div', { class: 'grid2' }, campo('Dal', custom.a, 'from'), campo('Al', custom.a, 'to')),
    h('div', { class: 'flabel ml-0' }, 'Periodo B (più recente)'), h('div', { class: 'grid2' }, campo('Dal', custom.b, 'from'), campo('Al', custom.b, 'to')),
    errore, h('button', { class: 'btn primary block', onClick: () => { const e = validaPeriodi(custom.a, custom.b); errore.textContent = e || ''; if (!e) { history.replaceState(null, '', `#/progressi/confronto?a1=${custom.a.from}&a2=${custom.a.to}&b1=${custom.b.from}&b2=${custom.b.to}`); disegna(); } } }, 'Confronta'));

  const menu = (nome, k) => riga(nome, h('select', { class: 'scelta', 'aria-label': nome, onChange: (e) => { scelte[k] = schede.find((x) => x.programId === e.target.value); disegna(); } }, schede.map((x) => h('option', { value: x.programId, selected: x === scelte[k] }, x.nome))));
  const pannelloSchede = conSchede ? h('div', { class: 'mb-3', hidden: modo !== 'schede' }, list(menu('Scheda A (di partenza)', 'a'), menu('Scheda B', 'b'))) : null;

  root.append(    segmented([...PREDEFINITI, ['custom', 'Date'], ...(conSchede ? [['schede', 'Schede']] : [])], modo, (v) => {
      modo = v;
      pannelloDate.hidden = v !== 'custom';
      if (pannelloSchede) pannelloSchede.hidden = v !== 'schede';
      if (v === 'schede') { history.replaceState(null, '', '#/progressi/confronto?s='); disegna(); } else if (v !== 'custom') { history.replaceState(null, '', `#/progressi/confronto?n=${v}`); disegna(); } else { disegna(); }
    }, 'Periodi da confrontare (settimane del periodo A e del periodo B)', { piccolo: true }),
    pannelloDate, ...(pannelloSchede ? [pannelloSchede] : []), corpo);

  function disegna() {
    let a; let b;
    if (modo === 'custom') {
      const e = validaPeriodi(custom.a, custom.b);
      if (e) { replace(corpo, notice('info', 'Scegli le date dei due periodi e premi «Confronta».')); return; }
      ({ a, b } = custom);
    } else if (modo === 'schede') {
      ({ a, b } = scelte);
      if (a === b) { replace(corpo, notice('info', 'Scegli due schede diverse.')); return; }
    } else ({ a, b } = periodiPredefiniti(today, Number(modo)));
    const costanzaDi = (r) => { const piano = planFor(data, r.from, r.to, today); const x = adherence(piano.items.filter((o) => !r.programId || o.programId === r.programId), r.from, r.to, today); return { previste: x.planned, svolte: x.completed + x.partial }; };
    const res = confrontaBlocchi({ workouts: data.workouts, events: data.events, exercises, tests, testTypes: tipiTest, a, b, costanza: { a: costanzaDi(a), b: costanzaDi(b) } });
    const colonna = (nome, r, g, n) => h('div', null, h('span', { class: 'fw-6' }, nome), h('div', { class: 'foot' }, `${formatShort(r.from)} – ${formatShort(r.to)}`), h('div', { class: 'foot' }, `${g} giorni · ${n} ${n === 1 ? 'seduta' : 'sedute'}`));
    const cardPeriodi = h('div', { class: 'card' }, h('div', { class: 'grid2' }, colonna(a.nome ? `A · ${a.nome}` : 'Periodo A', a, res.giorniA, res.nA), colonna(b.nome ? `B · ${b.nome}` : 'Periodo B', b, res.giorniB, res.nB)));
    // un periodo senza sedute non si confronta: un messaggio solo, e si propone un periodo che ha dati in tutti e due
    if (!res.nA || !res.nB) {
      const validi = SETTIMANE_PREDEFINITE.filter((n) => {
        const pp = periodiPredefiniti(today, n);
        const r = confrontaBlocchi({ workouts: data.workouts, events: data.events, exercises, tests, testTypes: tipiTest, a: pp.a, b: pp.b });
        return r.nA > 0 && r.nB > 0;
      });
      replace(corpo, cardPeriodi, h('div', { class: 'card mt-3' },
        h('p', null, !res.nA && !res.nB ? 'In questi due periodi non c\'è nessuna seduta svolta.' : `Nel periodo ${res.nA ? 'B' : 'A'} non c'è nessuna seduta svolta: non c'è nulla da confrontare.`),
        validi.length ? h('p', { class: 'foot mt-1' }, 'Prova con un periodo in cui hai sedute in tutti e due:') : h('p', { class: 'foot mt-1' }, 'Servono sedute svolte in entrambi i periodi: dopo qualche settimana di allenamento potrai confrontarli.'),
        validi.length ? h('div', { class: 'row wrap gap-2 mt-3' }, validi.map((n) => h('button', { class: 'btn gray sm', onClick: () => { modo = String(n); history.replaceState(null, '', `#/progressi/confronto?n=${n}`); pannelloDate.hidden = true; ctx.render(); } }, `${n} settimane`))) : null),
        h('div', { class: 'group-f' }, 'Descrive ciò che hai registrato, non le cause delle differenze.'));
      return;
    }
    const blocchi = [
      cardPeriodi,
      // un solo avviso, anche con più segnalazioni
      res.avvisi.length ? notice('warn', res.avvisi.length === 1 ? res.avvisi[0] : h('ul', { class: 'pl-4' }, res.avvisi.map((x) => h('li', null, x)))) : null,
    ];
    for (const g of res.gruppi) {
      if (!g.righe.length) continue;
      const celle = g.righe.map((r) => cellaRiga(r, tipiTest));
      blocchi.push(section(g.titolo, g.nota ? { info: g.nota } : {}, elencoConResto(celle, 'Mostra tutti', MAX_RIGHE)));
    }
    if (!blocchi.some((x) => x?.classList?.contains('sec'))) blocchi.push(notice('info', 'Nessun dato da confrontare in questi periodi.'));
    blocchi.push(h('div', { class: 'group-f' }, 'Descrive ciò che hai registrato, non le cause. ', info('Come leggere il confronto', 'Le differenze descrivono quello che hai registrato: non dicono quale causa le abbia prodotte (la stagione, gli impegni, la scheda, il caso). Più volume o più carico non sono di per sé «meglio». Solo i test hanno un verso, e si confrontano solo con lo stesso protocollo.')));
    replace(corpo, ...blocchi);
  }
  disegna();
  return root;
}
