// Progressi: solo dati registrati. Nessun andamento con meno di 3 misure; la stima e1RM è sempre
// etichettata e separata dai massimali misurati; il carico è descrittivo, senza soglie.
import { h, icon, page, section, list, cell, segLinks, segmented, empty, badge, groupF, cardHead, notice, info, chooseAction, elencoConResto } from './kit.js';
import { replace } from './dom.js';
import { workoutSummary, exerciseHistory, personalRecords, isCounted, kgFmt, migliaia } from '../core/calc.js';
import { trendsFor, recentRecords, exerciseTrend, sparkValues } from '../core/tendenze.js';
import { recoveryProgress, haDatiOrologio } from './recupero.js';
import { adherence } from '../core/pianificazione.js';

import { sommaCarico, settimaneConfrontate, gareDellaSettimana } from '../core/carico.js';
import { eventTitle, dateRegistrazioni, giorniCaricoMancante, isActive, eventDays } from '../core/eventi.js';
import { CATEGORIE } from '../core/catalog.js';
import { volumeSvolto } from '../core/volume.js';
import { muscoliSvolti } from '../core/muscoli.js';
import { mappaVolume } from './mappaMuscoli.js';
import { formatDate, formatShort, addDays, dateStr, daysBetween, weekStart, monthKey, nomeMese, parseDate, GIORNI_BREVI, capitalize } from '../core/dates.js';
import { barChart, lineChart, sparkline, strisciaGiorni, sommarioVariazione } from './chart.js';
import { setText, serieRaggruppate, CAT_ICON } from './comuni.js';
import { cardAtleta } from './prestazione.js';
import { loadData, planFor } from './azioni.js';
import { riferimentoCarico, istantanea, storiaStime } from '../core/carichi.js';
import { stimaSensata } from '../core/stimabile.js';
import { blocchiRiferimento, NOTA_RIFERIMENTI } from './programmazione.js';

// Quattro voci, in una riga anche a 320 px. Lo storico cronologico sta nel Calendario («Elenco»).
export const progressiTabs = (cur) => segLinks([['#/progressi', 'Riepilogo', cur === 'r'], ['#/progressi/esercizi', 'Esercizi', cur === 'e'], ['#/progressi/test', 'Test', cur === 't'], ['#/progressi/recupero', 'Recupero', cur === 'c']]);

// Sezioni «da approfondire»: chiuse di default (la pagina resta corta), aperte a richiesta; si ricorda la scelta finché l'app resta aperta.
const aperti = new Set(['carico']); // «Carico e recupero» è la parte più utile a un atleta: aperta, il volume resta chiuso
// (0.42.0) L'intestazione è un titolo di sezione con la freccia (non una riga d'elenco staccata dal contenuto): il contenuto sta
// subito sotto, come in ogni altra sezione. Il pulsante sta dentro il titolo (h2 > button), così resta un titolo per i lettori di schermo.
function approfondimento(chiave, titolo, sub, figli) {
  const box = h('div', { class: 'grid-wide', hidden: !aperti.has(chiave) }, figli);
  const bottone = h('button', { class: 'sec-toggle', 'aria-expanded': String(aperti.has(chiave)), onClick: () => {
    if (aperti.has(chiave)) aperti.delete(chiave); else aperti.add(chiave);
    box.hidden = !aperti.has(chiave);
    bottone.setAttribute('aria-expanded', String(aperti.has(chiave)));
  } }, h('span', { class: 'grow' }, h('span', { class: 'sec-toggle-t' }, titolo), h('span', { class: 'sec-toggle-s' }, sub)), icon('giu', 'chev'));
  return h('section', { class: 'sec' }, h('h2', { class: 'sec-toggle-h' }, bottone), box);
}

const PERIODI = [['S', 'Settimana'], ['M', '30 giorni'], ['6M', '6 mesi'], ['A', '1 anno']];
const NOME_PERIODO = { S: 'questa settimana', M: 'ultimi 30 giorni', '6M': 'ultimi 6 mesi', A: 'ultimo anno' };

function monthEnd(mk) {
  const [y, m] = mk.split('-').map(Number);
  return addDays(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1);
}

// la media del grafico conta tutti i periodi, riposi compresi: l'etichetta lo dice
const MEDIA_PER = { S: 'media al giorno', M: 'media al giorno', '6M': 'media a settimana', Y: 'media al mese', A: 'media al mese' };

export function buckets(period, today) {
  const out = [];
  if (period === 'S' || period === 'M') {
    const start = period === 'S' ? weekStart(today) : addDays(today, -29);
    const n = period === 'S' ? 7 : 30;
    for (let i = 0; i < n; i++) {
      const d = addDays(start, i);
      out.push({ from: d, to: d, label: period === 'S' ? GIORNI_BREVI[i] : String(parseDate(d).getDate()), sub: capitalize(formatDate(d, { weekday: true })) });
    }
  } else if (period === '6M') {
    const start = weekStart(addDays(today, -7 * 25));
    for (let i = 0; i < 26; i++) {
      const d = addDays(start, i * 7);
      out.push({ from: d, to: addDays(d, 6), label: formatShort(d), sub: `Settimana del ${formatDate(d)}` });
    }
  } else {
    let mk = monthKey(today);
    const list = [];
    for (let i = 0; i < 12; i++) {
      list.unshift(mk);
      const [y, m] = mk.split('-').map(Number);
      mk = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
    }
    for (const k of list) {
      const m = Number(k.slice(5)) - 1;
      out.push({ from: `${k}-01`, to: monthEnd(k), label: nomeMese(m)[0].toUpperCase(), sub: `${capitalize(nomeMese(m))} ${k.slice(0, 4)}` });
    }
  }
  return out;
}

// Sotto il grafico del carico: da dove viene (palestra, fuori palestra (Ultimate, gare, corsa), quanto è stimato) e, solo se c'è, la settimana più carica
// rispetto al «solito» dell'atleta, con le gare vicine. È un confronto con le sue settimane, non una soglia di rischio, e si
// fa solo con abbastanza settimane registrate (core/carico.js). I dati mancanti restano fuori e non spingono verso nessuna conclusione.
function caricoScomposto(data, from, to) {
  const c = sommaCarico(data.workouts, data.events, from, to);
  const alta = settimaneConfrontate(data.workouts, data.events, from, to).filter((s) => s.piuAltaDelSolito).pop();
  const gare = alta ? gareDellaSettimana(data.events, alta.week) : [];
  return h('div', null,
    h('p', { class: 'foot mt-2' }, [`Palestra ${kgFmt(c.gym)}`, `Fuori palestra ${kgFmt(c.sport)}${c.stimato ? ` (di cui stimato ${kgFmt(c.stimato)})` : ''}`].join(' · ')),
    // (0.42.0) una riga: il fatto e i numeri; il resto («un confronto con le tue settimane, non un limite») dietro la ⓘ
    alta ? notice('info', h('span', null, h('b', null, 'Settimana più carica del solito'),
      ` · ${formatShort(alta.week)}–${formatShort(addDays(alta.week, 6))}${gare.length ? `, con ${gare.map((g) => `«${g}»`).join(' e ')}` : ''}: ${kgFmt(alta.totale)} contro ${kgFmt(alta.media)} di media `),
      info('Settimana più carica del solito', `Dal ${formatDate(alta.week)} al ${formatDate(addDays(alta.week, 6))} il carico registrato (RPE × minuti) è stato ${kgFmt(alta.totale)}, contro una media di ${kgFmt(alta.media)} nelle ${alta.settimanePrecedenti} settimane precedenti.`, 'È un confronto con le tue settimane, non un limite né un rischio: contano anche recupero e sensazioni.')) : null);
}

export async function riepilogo(ctx, params) {
  const { repo } = ctx;
  const today = dateStr();
  const data = await loadData(repo);
  const [exercises, tests] = await Promise.all([repo.listExercises({ withArchived: true }), repo.listTests()]);
  const root = page({ title: 'Progressi' }, progressiTabs('r'));
  const hasAny = data.workouts.some(isCounted) || data.events.some((e) => isActive(e) && e.status === 'svolto') || tests.length || data.recovery.length || haDatiOrologio(data);
  if (!hasAny) {
    root.append(empty('progressi', 'Ancora nessun dato', 'Dopo le prime sedute qui trovi costanza, volume, carico, tendenze e record. Niente numeri inventati: solo quello che registri.', h('a', { class: 'btn primary block', href: '#/oggi' }, 'Vai a Oggi')));
    return root;
  }
  let period = ['S', 'M', '6M', 'A'].includes(params?.query?.get('p')) ? params.query.get('p') : 'M';
  const box = h('div');
  // la risposta a «Sto diventando un atleta migliore?» è in cima, con subito sotto le due letture più ampie: com'è andata la scheda
  // attuale e il confronto tra due periodi (mai un punteggio)
  const quadroTest = tests.length ? await cardAtleta(ctx, data) : null;
  const attuale = (data.programs || []).find((q) => q.isCurrent && !q.archived && !q.eliminata);
  const attualeSvolta = attuale && data.workouts.some((w) => w.source?.programId === attuale.id && w.status !== 'annullata');
  // il periodo sta subito sopra i numeri che cambia
  if (quadroTest) root.append(h('div', { class: 'mt-3' }, quadroTest));
  root.append(h('div', { class: 'mt-4' }, segmented(PERIODI, period, (p) => { period = p; history.replaceState(null, '', `#/progressi?p=${p}`); draw(); }, 'Periodo', { piccolo: true })), box);
  root.append(section(null, {}, list(
    attualeSvolta ? cell({ icon: 'tendenza', tint: 't-gym', title: 'Scheda attuale: com\'è andata', sub: attuale.name, href: `#/schede/${attuale.id}/resoconto` }) : null,
    cell({ icon: 'regola', tint: 't-gray', title: 'Confronta due periodi', sub: 'Per esempio le ultime 8 settimane e le 8 precedenti', href: '#/progressi/confronto' }))));

  function draw() {
    const bs = buckets(period, today);
    const from = bs[0].from;
    const to = bs[bs.length - 1].to;
    const plan = planFor(data, from, to, today);
    const ws = data.workouts.filter((w) => w.date >= from && w.date <= to);
    const counted = ws.filter(isCounted);
    const evs = data.events.filter((e) => isActive(e) && e.status === 'svolto' && e.type !== 'riposo' && eventDays(e).some((d) => d >= from && d <= to));
    const inB = (b, d) => d >= b.from && d <= b.to;

    const giornate = evs.flatMap((e) => dateRegistrazioni(e).filter((d) => d >= from && d <= to && d <= today));
    // Il grafico usa le giornate registrate. Un blocco complessivo vale un'attività.
    const pts = bs.map((b) => {
      const g = counted.filter((w) => inB(b, w.date)).length;
      const e = giornate.filter((d) => inB(b, d)).length;
      const p = plan.items.filter((o) => inB(b, o.date) && o.status !== 'spostata').length;
      return { label: b.label, sub: b.sub, segments: [{ v: g, color: 'var(--g-palestra)' }, { v: e, color: 'var(--g-fuori)' }],
        planned: p, detail: 'Palestra ' + g + (p ? ' (previste ' + p + ')' : '') + ' · Registrazioni fuori palestra ' + e };
    });
    const adh = adherence(plan.items, from, to, today);
    const sumVol = counted.reduce((a, w) => a + workoutSummary(w).volume, 0);

    const cards = []; // sempre visibili
    const volCards = []; // da approfondire: volume e serie
    const caricoCards = []; // da approfondire: carico e recupero
    if (counted.length || giornate.length || plan.items.length) cards.push(h('div', { class: 'card' }, cardHead('schede', 'Allenamenti', { tint: 't-gym' }),
      // giorno per giorno (7 e 30 giorni) un pallino per attività; per settimane e mesi le barre con il previsto come contorno
      (period === 'S' || period === 'M' ? strisciaGiorni : barChart)(period === 'S' || period === 'M'
        ? pts.map((p) => ({ label: p.label, sub: p.sub, gym: p.segments[0].v, fuori: p.segments[1].v, previste: p.planned, detail: p.detail }))
        : pts, { summary: { k: capitalize(NOME_PERIODO[period]), v: String(counted.length + giornate.length), d: `${counted.length} in palestra · ${giornate.length} registrazioni fuori palestra` }, describe: `Allenamenti ${NOME_PERIODO[period]}: ${counted.length} sedute di palestra e ${giornate.length} registrazioni fuori palestra` }),
      h('div', { class: 'legend' }, h('span', { class: 'status t-gym' }, h('i'), 'Palestra'), h('span', { class: 'status t-ultimate' }, h('i'), 'Fuori palestra'), plan.items.length ? h('span', { class: 'status programmata' }, h('i'), 'Previste') : null)));

    // 2. Costanza: previste e svolte
    // (senza sedute previste non c'è nulla da dire: il riquadro dei numeri mostra «—»)
    if (adh.planned) cards.push(h('div', { class: 'card' }, cardHead('calendario', 'Presenza', { tint: 't-ultimate', when: capitalize(NOME_PERIODO[period]) }),
      h('div', null,
        h('div', { class: 'big' }, `${adh.pct}`, h('small', null, '%')),
        h('p', { class: 'muted small', style: 'margin:var(--sp-1) 0 var(--sp-3)' }, `${adh.completed + adh.partial} ${adh.completed + adh.partial === 1 ? 'seduta svolta' : 'sedute svolte'} su ${adh.planned} ${adh.planned === 1 ? 'prevista' : 'previste'} fino a oggi`),
        h('div', { class: 'meter', role: 'img', 'aria-label': `Costanza ${adh.pct}%` }, h('i', { style: `width:${adh.pct}%` })),
        h('div', { class: 'legend' }, badge('completata', `${adh.completed} ${adh.completed === 1 ? 'completata' : 'completate'}`), badge('parziale', `${adh.partial} ${adh.partial === 1 ? 'parziale' : 'parziali'}`), badge('saltata', `${adh.skipped} ${adh.skipped === 1 ? 'saltata' : 'saltate'}`), adh.missing ? badge('non_registrata', `${adh.missing} senza esito`) : null),
        plan.extra.filter(isCounted).length ? h('p', { class: 'foot mt-2' }, `Più ${plan.extra.filter(isCounted).length} ${plan.extra.filter(isCounted).length === 1 ? 'seduta' : 'sedute'} fuori programma.`) : null)))

    // 3. Volume
    if (sumVol > 0) {
      const vp = bs.map((b) => ({ label: b.label, sub: b.sub, segments: [{ v: Math.round(counted.filter((w) => inB(b, w.date)).reduce((a, w) => a + workoutSummary(w).volume, 0)), color: 'var(--g-palestra)' }] }));
      volCards.push(h('div', { class: 'card' }, cardHead('progressi', 'Volume delle serie con peso', { tint: 't-gym' }),
        barChart(vp, { unit: 'kg', avg: true, mediaNome: MEDIA_PER[period], fmt: (v) => migliaia(Math.round(v)), summary: { k: 'Totale', v: migliaia(Math.round(sumVol)), unit: 'kg', d: 'Carico × ripetizioni, incluso il peso corporeo automatico' } })));
    }

    // 3b. Muscoli allenati: serie di lavoro svolte per muscolo (riscaldamento escluso; unilaterali per lato)
    const exMapRiep = new Map(exercises.map((e) => [e.id, e]));
    const vg = volumeSvolto(data.workouts, exMapRiep, from, to);
    // Muscoli allenati nel periodo (spunto dalle app di palestra con la mappa del corpo): serie di lavoro svolte per muscolo, con lo
    // stesso conteggio frazionario della scheda. Solo descrizione: nessun «muscolo da allenare», nessun recupero stimato.
    const ms = muscoliSvolti(data.workouts, exMapRiep, from, to);
    const mappa = mappaVolume(ms.muscoli, { unita: 'Serie nel periodo', nota: `Serie di lavoro svolte ${NOME_PERIODO[period]}${vg.riscaldamento ? ` (riscaldamento escluso: ${vg.riscaldamento} serie)` : ''}. Ogni serie conta 1 per i muscoli che allena direttamente e metà per quelli che coinvolge; nei lavori unilaterali una per lato. Il colore è in proporzione al muscolo con più serie. Salti, sprint, lanci e mobilità non sono contati.` });
    const muscoliCard = mappa ? h('div', { class: 'card' }, mappa) : null;

    // 4. Carico registrato (RPE × minuti), descrittivo
    const loadPts = bs.map((b) => {
      const c = sommaCarico(counted, evs, b.from, b.to < today ? b.to : today);
      return { label: b.label, sub: b.sub, segments: [{ v: c.gym, color: 'var(--g-palestra)' }, { v: c.sport, color: 'var(--g-fuori)' }] };
    });
    const limite = to < today ? to : today;
    const riposi = new Set(data.events.filter((e) => isActive(e) && e.status === 'svolto' && e.type === 'riposo').flatMap(eventDays).filter((d) => d >= from && d <= limite));
    if (riposi.size) cards.push(h('div', { class: 'card' }, cardHead('luna', 'Riposo registrato'),
      h('p', { class: 'small' }, riposi.size === 1 ? '1 giornata di riposo nel periodo.' : `${riposi.size} giornate di riposo nel periodo.`)));
    const c = sommaCarico(counted, evs, from, limite);
    const totLoad = c.totale;
    const manca = evs.map((e) => ({ e, date: giorniCaricoMancante(e, from, limite) })).filter((x) => x.date.length);
    if (counted.length || evs.length) caricoCards.push(h('div', { class: 'card' }, cardHead('fiamma', 'Carico registrato', { tint: 't-torneo' }),
      totLoad ? barChart(loadPts, { unit: 'RPE×min', summary: { k: c.gymMancanti || c.sportMancanti ? 'Totale parziale' : 'Totale', v: migliaia(totLoad), unit: 'RPE×min' } }) : h('p', { class: 'muted small' }, 'Ancora nessun carico: inserisci sforzo (RPE) e durata quando chiudi una seduta o registri un\'attività.'),
      totLoad ? h('div', { class: 'legend' }, h('span', { class: 'status t-gym' }, h('i'), 'Palestra'), h('span', { class: 'status t-ultimate' }, h('i'), 'Fuori palestra')) : null,
      totLoad ? caricoScomposto(data, from, to) : null,
      c.gymMancanti ? h('p', { class: 'foot mt-2' }, c.gymMancanti === 1 ? 'Una seduta in palestra senza sforzo o durata.' : c.gymMancanti + ' sedute in palestra senza sforzo o durata.') : null,
      c.sportMancanti ? h('p', { class: 'foot mt-2' }, c.sportMancanti === 1 ? 'Una giornata fuori palestra senza sforzo o durata.' : c.sportMancanti + ' giornate fuori palestra senza sforzo o durata.') : null,
      ...manca.slice(0, 3).map(({ e, date }) => h('a', { class: 'btn sm plain', href: '#/attivita/' + e.id }, eventTitle(e) + ' · ' + date.map((d) => formatShort(d)).join(', '))),
      c.stimato ? h('p', { class: 'foot mt-2' }, 'Il totale conserva il carico dei tornei registrati in blocco. La ripartizione tra le giornate è stimata.') : null));


    // 4b. Recupero: le sensazioni registrate, accanto al carico (nessuna interpretazione)
    const recCard = recoveryProgress(ctx, data, from, to);
    if (recCard) caricoCards.push(recCard);
    if (!recCard && haDatiOrologio(data)) caricoCards.push(list(cell({ title: 'Dati dell’orologio', href: '#/progressi/recupero', icon: 'polso', sub: 'Apri le misure e la copertura del periodo' })));

    // 5. Tendenze e 6. record
    const trends = trendsFor(data.workouts, exercises, from, to);
    const recs = recentRecords(data.workouts, from, to);
    // elenchi lunghi: le prime righe subito, il resto a richiesta («Tutte (n)»)
    // (0.42.0) «Tutte (n)» è l'ultima riga dell'elenco stesso, come nelle app di sistema: prima era una scritta staccata sotto
    const conResto = (righe, voce, titolo, nota) => section(titolo, {}, elencoConResto(righe, voce), nota);
    const righeTendenze = trends.map((t) => {
      const vals = t.values; // stessa metrica in tutte le sedute
      return cell({ icon: t.kind === 'miglioramento' ? 'tendenza' : t.kind === 'calo' ? 'giu' : 'regola', tint: t.kind === 'miglioramento' ? 't-gym' : t.kind === 'calo' ? 't-danger' : 't-gray', title: t.exercise.name,
        sub: conLinea(`${capitalize(t.label)} · ${t.sessions} sedute`, vals), href: `#/progressi/esercizio/${t.exercise.id}`,
        right: h('span', { class: `delta ${t.kind === 'miglioramento' ? 'up' : t.kind === 'calo' ? 'down' : 'flat'}` }, `${t.deltaPct > 0 ? '+' : ''}${String(t.deltaPct).replace('.', ',')}%`) });
    });
    const righeRecord = recs.map((r) => cell({ icon: 'medaglia', tint: 't-torneo', title: r.name, sub: `${formatDate(r.date)} · prima ${kgFmt(r.prev)} kg`, value: `${kgFmt(r.load)} kg`, href: `#/seduta/${r.workoutId}` }));
    replace(box, h('div', { class: 'grid-wide' }, cards),
      caricoCards.length ? approfondimento('carico', 'Carico e recupero', 'RPE × minuti, gare e diario del recupero', caricoCards) : null,
      muscoliCard ? approfondimento('muscoli', 'Muscoli allenati', 'Serie di lavoro svolte per muscolo', [muscoliCard]) : null,
      volCards.length ? approfondimento('volume', 'Volume', 'Carico × ripetizioni per seduta', volCards) : null,
      trends.length ? conResto(righeTendenze, 'Tutte', 'Tendenze', groupF('Confronto tra le prime e le ultime 2 sedute del periodo. Sotto il 2,5% di variazione l\'andamento è considerato stabile.'))
        : section('Tendenze', {}, h('div', { class: 'card muted small' }, 'Servono almeno 4 sedute dello stesso esercizio nel periodo per indicare una tendenza.')),
      recs.length ? conResto(righeRecord, 'Tutti', 'Record del periodo', groupF('Carico più alto mai sollevato, misurato (non stimato).')) : null);
  }
  draw();
  return root;
}

// testo della riga con sotto la linea dell'andamento (a destra restano solo la percentuale e la freccia)
const conLinea = (testo, vals) => { const linea = vals.length >= 2 ? sparkline(vals) : null; return linea ? [h('span', null, testo), linea] : testo; };

export async function elencoEsercizi(ctx) {
  const { repo } = ctx;
  const [workouts, exercises] = await Promise.all([repo.listWorkouts(), repo.listExercises({ withArchived: true })]);
  const root = page({ title: 'Progressi' }, progressiTabs('e'));
  const rows = exercises.map((e) => ({ e, hist: exerciseHistory(workouts, e.id, { stima: stimaSensata(e) }) })).filter((r) => r.hist.length);
  if (!rows.length) { root.append(empty('progressi', 'Nessun esercizio svolto', 'Dopo la prima seduta trovi qui carichi, ripetizioni, record e andamento di ogni esercizio.')); return root; }
  let cat = '';
  let ordine = 'recenti';
  const chips = h('div', { class: 'chips' });
  const box = h('div');
  // con molti esercizi serve ritrovarli: per ultima seduta (come prima), per numero di sedute o in ordine alfabetico
  // (0.42.0) un comando solo «Ordina: Recenti ⌄» che apre le scelte: quattro segmenti sopra l'elenco pesavano più dei filtri
  const ORDINI = [['recenti', 'Recenti'], ['piu', 'Più svolti'], ['migl', 'Più migliorati'], ['az', 'A–Z']];
  const ordinamento = rows.length > 4 ? h('button', { type: 'button', class: 'btn sm plain ordina', 'aria-haspopup': 'dialog', onClick: async () => {
    const v = await chooseAction('Ordina gli esercizi', ORDINI.map(([k, l]) => ({ value: k, label: l, icon: k === ordine ? 'spunta' : null })));
    if (v && v !== ordine) { ordine = v; draw(); }
  } }) : null;
  const trendDi = (r) => exerciseTrend(r.hist.slice(-8), r.e.measure);
  const etichettaMisura = (l) => ({ 'massimale stimato': 'massimale stimato', 'carico massimo': 'carico massimo', 'durata massima': 'durata' }[l] || 'ripetizioni'); // quale misura dice la percentuale a destra
  const draw = () => {
    if (ordinamento) replace(ordinamento, h('span', null, `Ordina: ${ORDINI.find(([k]) => k === ordine)[1]}`), icon('giu'));
    replace(chips, h('button', { class: 'chip', 'aria-pressed': String(!cat), onClick: () => { cat = ''; draw(); } }, 'Tutti'),
      ...Object.entries(CATEGORIE).filter(([k]) => rows.some((r) => r.e.categoria === k)).map(([k, v]) => h('button', { class: 'chip', 'aria-pressed': String(cat === k), onClick: () => { cat = cat === k ? '' : k; draw(); } }, v)));
    const ordina = { recenti: (a, b) => b.hist[b.hist.length - 1].date.localeCompare(a.hist[a.hist.length - 1].date), piu: (a, b) => b.hist.length - a.hist.length || a.e.name.localeCompare(b.e.name, 'it'), migl: (a, b) => (trendDi(b)?.deltaPct ?? -Infinity) - (trendDi(a)?.deltaPct ?? -Infinity) || a.e.name.localeCompare(b.e.name, 'it'), az: (a, b) => a.e.name.localeCompare(b.e.name, 'it') }[ordine];
    replace(box, list(...rows.filter((r) => !cat || r.e.categoria === cat).sort(ordina).map(({ e, hist }) => {
      const last = hist[hist.length - 1];
      const tr = exerciseTrend(hist.slice(-8), e.measure);
      const vals = sparkValues(hist.slice(-8), e.measure); // una sola metrica per esercizio
      // la riga è stretta: data breve e, se l'andamento è piatto (0%), niente percentuale né linea (sarebbero solo rumore)
      const piatto = !tr || tr.deltaPct === 0;
      const testo = [`${hist.length} ${hist.length === 1 ? 'seduta' : 'sedute'}`, formatShort(last.date), piatto ? null : etichettaMisura(tr.label)].filter(Boolean).join(' · ');
      return cell({ icon: CAT_ICON[e.categoria] || 'schede', tint: 't-gym', title: e.name, sub: piatto ? testo : conLinea(testo, vals), href: `#/progressi/esercizio/${e.id}`,
        right: piatto ? null : h('span', { class: `delta ${tr.kind === 'miglioramento' ? 'up' : tr.kind === 'calo' ? 'down' : 'flat'}` }, `${tr.deltaPct > 0 ? '+' : ''}${String(tr.deltaPct).replace('.', ',')}%`) });
    })));
  };
  draw();
  root.append(...[chips, ordinamento ? h('div', { class: 'row mt-2 mb-2', style: 'justify-content:flex-end' }, ordinamento) : null, box].filter(Boolean));
  return root;
}

// «I tuoi dati» di un esercizio: record, massimali, andamento e sedute. È la seconda vista della pagina unica dell'esercizio
// (ui/esercizi.js); restituisce un blocco da mettere sotto l'intestazione.
export async function datiEsercizio(ctx, ex, query) {
  const { repo } = ctx;
  const id = ex.id;
  const [workouts, tests] = await Promise.all([repo.listWorkouts(), repo.listTests()]);
  const stima = stimaSensata(ex); // i lavori balistici non hanno un massimale stimato
  const allHist = exerciseHistory(workouts, id, { stima });
  const rec = personalRecords(workouts, id, { stima });
  const measured = tests.filter((t) => t.typeId === 'forza' && t.exerciseId === id).sort((a, b) => b.date.localeCompare(a.date));
  const root = h('div', { class: 'dati-esercizio' });
  if (!allHist.length && !measured.length) { root.append(empty('progressi', 'Nessun dato', 'Non hai ancora svolto questo esercizio: dopo la prima seduta qui compaiono record e andamento.')); return root; }
  const kg = ex.measure === 'kg_reps' || ex.measure === 'kg_time';

  // una sola stima del massimale in pagina: quella di «Massimali e carichi» (robusta, con data e affidabilità). La miglior stima di una
  // serie singola compare solo se quella non c'è.
  const rif = kg ? riferimentoCarico({ workouts, tests, exerciseId: id, today: dateStr(), stima }) : null;
  const recBox = h('div', { class: 'grid2' });
  if (rec.maxLoad) recBox.append(h('div', { class: 'card' }, h('div', { class: 'card-h t-torneo' }, icon('medaglia'), h('span', null, rec.maxLoad.totale ? 'Carico totale massimo' : 'Carico massimo')), h('div', { class: 'mid' }, `${kgFmt(rec.maxLoad.load)} kg × ${rec.maxLoad.reps}`), h('div', { class: 'foot' }, `${rec.maxLoad.totale ? 'Scritto da te, corpo compreso' : 'Sollevato in seduta'} · ${formatDate(rec.maxLoad.date)}`)));
  if (rec.bestE1rm && !rif?.stima) recBox.append(h('div', { class: 'card' }, cardHead('tendenza', 'Miglior stima', { tint: 't-gym' }), h('div', { class: 'mid' }, `≈ ${kgFmt(rec.bestE1rm.value)} kg`), h('div', { class: 'foot' }, `Stima e1RM da ${kgFmt(rec.bestE1rm.load)} × ${rec.bestE1rm.reps} · non testato`)));
  if (measured.length && !kg) recBox.append(h('div', { class: 'card' }, cardHead('cronometro', 'Massimale testato', { tint: 't-test' }), h('div', { class: 'mid' }, `${kgFmt(measured[0].value)} kg × ${measured[0].reps}`), h('div', { class: 'foot' }, `Prova di forza · ${formatDate(measured[0].date)}`)));
  if (rec.maxReps) recBox.append(h('div', { class: 'card' }, cardHead('medaglia', 'Più ripetizioni', { tint: 't-gym' }), h('div', { class: 'mid' }, String(rec.maxReps.reps)), h('div', { class: 'foot' }, formatDate(rec.maxReps.date))));
  if (rec.maxDuration) recBox.append(h('div', { class: 'card' }, cardHead('cronometro', 'Durata più lunga', { tint: 't-gym' }), h('div', { class: 'mid' }, `${rec.maxDuration.sec} s`), h('div', { class: 'foot' }, formatDate(rec.maxDuration.date))));
  root.append(recBox);
  const st = kg && stima ? storiaStime(workouts, id) : [];
  if (kg) {
    if (rif.prova || rif.stima || rif.ultimo) {
      const snap = istantanea(rif);
      root.append(section('Massimali e carichi', { info: NOTA_RIFERIMENTI }, blocchiRiferimento(snap), ...rif.note.map((n) => h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, n))));
    }
  }

  let range = ['3M', '6M', 'A', 'T'].includes(query?.get('p')) ? query.get('p') : 'T';
  let metrica = null; // la metrica mostrata: una sola alla volta (mai mescolate), scelta con il selettore
  const charts = h('div');
  root.append(section('Andamento', {}, segmented([['3M', '3 mesi'], ['6M', '6 mesi'], ['A', '1 anno'], ['T', 'Tutto']], range, (v) => { range = v; drawCharts(); }, 'Periodo', { piccolo: true }), charts));
  function drawCharts() {
    const from = range === 'T' ? '0000' : addDays(dateStr(), range === '3M' ? -91 : range === '6M' ? -182 : -365);
    const hist = allHist.filter((p) => p.date >= from);
    // ogni voce: etichetta corta per il selettore e la card del grafico (lo stesso contenuto di prima, una alla volta)
    const card = (title, ic, pts, unit, note, color, etichetta) => {
      const c = lineChart(pts, { unit, color, summary: sommarioVariazione(pts, { unit, fmt: kgFmt }) }); // l'ultimo valore è già sopra (Massimali e carichi): qui la variazione
      const nodo = h('div', { class: 'card' }, h('div', { class: 'card-h t-gym' }, icon(ic), h('span', null, title)),
        c || h('p', { class: 'muted small' }, `Servono almeno 3 sedute in giorni diversi per mostrare un andamento (nel periodo: ${new Set(pts.map((p) => p.date)).size}).`),
        note ? h('p', { class: 'foot mt-2' }, note) : null);
      return { id: etichetta || title, nodo, ok: !!c };
    };
    const P = (arr, f) => arr.filter((p) => f(p)).map((p) => ({ date: p.date, label: formatShort(p.date), y: f(p), detail: p.sets.map((s) => setText(s, ex.measure)).slice(0, 4).join(' · ') }));
    const cards = [];
    // le schede con carico compaiono solo se almeno una serie ha un carico (altrimenti, a corpo libero, restano le ripetizioni)
    // (il peso corporeo inserito in automatico non è un carico scelto: da solo non genera schede di carico)
    const conCarico = hist.some((p) => p.sets.some((s) => s.load > 0 && !s.autoBodyweight));
    if (kg && conCarico) {
      const totale = hist.some((p) => p.usesBodyweight);
      cards.push(card(totale ? 'Carico totale più alto per seduta' : 'Carico più alto per seduta', 'progressi', P(hist, (p) => p.topLoad), 'kg', totale ? 'Solo i carichi che hai scritto, corpo compreso. Il peso corporeo automatico non è un carico: si segue nelle ripetizioni.' : null, undefined, 'Carico'));
      // stima del massimale: con almeno 3 stime robuste si mostra quella (mediana delle ultime sedute, come in «Massimali e carichi»),
      // altrimenti la stima seduta per seduta
      const stP = st.filter((x) => x.date >= from);
      if (st.length >= 3) cards.push(card('Massimale stimato', 'tendenza', stP.map((x) => ({ date: x.date, label: formatShort(x.date), y: x.value, detail: `${x.n} ${x.n === 1 ? 'seduta' : 'sedute'} · affidabilità ${x.affidabilita}` })), 'kg', 'Stima, non un massimale testato: mediana delle migliori delle ultime 3 sedute, così una seduta anomala non la sposta. Senza RPE o RIR può risultare per difetto.', 'var(--c-ultimate)', 'Massimale stimato'));
      else cards.push(card('Massimale stimato (e1RM)', 'tendenza', P(hist, (p) => p.e1rm), 'kg', `Stima (formula di Epley) dalle serie di lavoro con carico fino a 10 ripetizioni, contando anche le ripetizioni in riserva se hai registrato RPE o RIR: non è un massimale testato. Il riscaldamento e le serie lontane dal cedimento non contano.${hist.some((p) => p.sets.some((s) => s.load > 0 && s.reps > 10)) ? ' Le serie con più di 10 ripetizioni restano registrate e contano in volume e record, ma non entrano nella stima perché oltre quel numero la stima non è affidabile.' : ''}`, 'var(--c-ultimate)', 'Massimale stimato'));
      cards.push(card('Volume per seduta', 'schede', P(hist, (p) => Math.round(p.volume)), 'kg', hist.some((p) => p.autoBodyweightSets) ? 'Carico × ripetizioni; il peso corporeo automatico è incluso.' : null, undefined, 'Volume'));
    }
    // serie senza carico (per esempio trazioni a corpo libero): si segue il numero di ripetizioni
    if (kg && hist.some((p) => p.bwMaxReps)) cards.unshift(card('Ripetizioni a corpo libero (serie migliore)', 'progressi', P(hist, (p) => p.bwMaxReps), 'rip', null, undefined, 'Ripetizioni'));
    if (!kg && ex.measure === 'time') cards.push(card('Durata massima per seduta', 'cronometro', P(hist, (p) => p.maxDuration), 's', null, undefined, 'Durata'));
    else if (!kg) { cards.push(card('Ripetizioni nella serie migliore', 'progressi', P(hist, (p) => p.maxSetReps), 'rip', null, undefined, 'Serie migliore')); cards.push(card('Ripetizioni totali per seduta', 'schede', P(hist, (p) => p.totalReps), 'rip', null, undefined, 'Totali')); }
    const rp = P(hist, (p) => p.rpeAvg);
    if (rp.length) cards.push(card('Sforzo medio delle serie (RPE)', 'fiamma', rp, '', null, 'var(--c-torneo)', 'RPE'));
    // un solo grafico alla volta: il selettore sceglie la metrica (mai mescolate); con troppo pochi dati un solo messaggio
    if (!cards.length || !cards.some((c) => c.ok)) {
      const sedute = new Set(hist.map((p) => p.date)).size;
      replace(charts, h('p', { class: 'muted small' }, `Servono almeno 3 sedute in giorni diversi per mostrare un andamento (nel periodo: ${sedute}).`));
      return;
    }
    if (!cards.some((c) => c.id === metrica)) metrica = (cards.find((c) => c.ok) || cards[0]).id;
    const mostra = () => {
      const c = cards.find((x) => x.id === metrica);
      replace(charts, cards.length > 1 ? segmented(cards.map((x) => [x.id, x.id]), metrica, (v) => { metrica = v; mostra(); }, 'Che cosa mostrare', { piccolo: true }) : null, h('div', { class: 'mt-2' }, c.nodo));
    };
    mostra();
  }
  drawCharts();

  if (allHist.length) {
    const righe = [...allHist].reverse().map((p) => cell({ title: formatDate(p.date), sub: serieRaggruppate(p.sets, ex.measure, { massimo: 6 }), href: `#/seduta/${p.workoutId}` }));
    root.append(section('Sedute', {}, elencoConResto(righe, 'Tutte', 5)));
  }
  return root;
}
