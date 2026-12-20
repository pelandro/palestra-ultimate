// «Sto diventando un atleta migliore per giocare a Ultimate?» Solo ciò che l'app misura davvero: test confrontabili,
// forza stimata dalle sedute, differenza tra i lati e costanza in palestra, uno accanto all'altro e senza dire che uno
// causa l'altro. Non misura il gioco, la velocità massima né le decisioni in campo.
import { h, section, list, cell, empty, segmented, groupF, notice, cardHead } from './kit.js';
import { replace } from './dom.js';
import { formatTestValue } from '../core/testAtletici.js';
import { confrontoTest, differenzaLati, forzaStimata, lettura, pesiDaStorico, CAPACITA } from '../core/prestazione.js';
import { adherence } from '../core/pianificazione.js';
import { addDays, dateStr, formatDate, daysBetween } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { loadData, planFor } from './azioni.js';
import { sparkline } from './chart.js';
import { p } from '../core/parametri.js';

const PERIODI = [['3M', '3 mesi', 91], ['6M', '6 mesi', 182], ['A', '1 anno', 365]];
const STATO = {
  migliorato: ['↑ Migliorato', 't-gym'], peggiorato: ['↓ Peggiorato', 't-danger'], stabile: ['= Entro la variabilità', 't-gray'],
  'protocollo-diverso': ['≠ Protocollo diverso', 't-info'], 'metodo-mancante': ['Metodo da confermare', 't-info'], 'dati-insufficienti': ['… Un solo risultato', 't-gray'], 'nessun-dato-nel-periodo': ['Nessun test nel periodo', 't-gray'],
};
const num = (n, dec = 1) => String(Math.round(n * 10 ** dec) / 10 ** dec).replace('.', ',');


// Riassunto per la pagina «Progressi»: la stessa lettura della pagina di dettaglio, sugli ultimi 3 mesi, con i conteggi per stato.
// Distingue ciò che è migliorato (misurato), ciò che è stabile o peggiorato, i dati insufficienti, i test non confrontabili
// (protocolli diversi) e i test non recenti. Nessun punteggio: solo i test registrati dall'utente.
export async function cardAtleta(ctx, data) {
  const { repo } = ctx;
  const [tests, types, profHist, profile] = await Promise.all([repo.listTests(), repo.testTypes(), repo.profileHistory(), repo.getProfile()]);
  const oggi = dateStr();
  const giorni = PERIODI[0][2];
  const from = addDays(oggi, -giorni);
  const conf = confrontoTest({ tests, types, from, to: oggi, events: data.events, pesi: pesiDaStorico(profHist, profile.pesoKg) });
  const plan = planFor(data, from, oggi, oggi);
  const costanza = adherence(plan.items, from, oggi, oggi);
  const l = lettura(conf, { costanza: costanza.planned ? { previste: costanza.planned, svolte: costanza.completed + costanza.partial } : null, periodoGiorni: giorni });
  const conta = (s) => conf.filter((c) => c.stato === s).length;
  const etichette = [
    [conta('migliorato'), '↑', 'migliorat', 'o', 'i', 't-gym'],
    [conta('stabile'), '=', 'stabil', 'e', 'i', 't-gray'],
    [conta('peggiorato'), '↓', 'peggiorat', 'o', 'i', 't-danger'],
  ].filter(([n]) => n > 0).map(([n, sim, rad, s1, sn, cls]) => h('span', { class: `tag tagwrap ${cls}` }, `${sim} ${n} ${rad}${n === 1 ? s1 : sn}`));
  const nonConf = conta('protocollo-diverso');
  const pochi = conta('dati-insufficienti');
  const senzaMetodo = conta('metodo-mancante');
  if (senzaMetodo) etichette.push(h('span', { class: 'tag tagwrap' }, senzaMetodo + ' con metodo da confermare'));
  const fuori = conta('nessun-dato-nel-periodo');
  if (nonConf) etichette.push(h('span', { class: 'tag tagwrap' }, `≠ ${nonConf} con protocollo diverso`));
  if (pochi) etichette.push(h('span', { class: 'tag tagwrap' }, `… ${pochi} con un solo risultato`));
  if (fuori) etichette.push(h('span', { class: 'tag tagwrap' }, `${fuori} senza test negli ultimi 3 mesi`));
  const ultimi = tests.length ? tests.reduce((a, t) => (t.date > a ? t.date : a), '') : null;
  const vecchio = ultimi && daysBetween(ultimi, oggi) > p('prestazione.testVecchioGiorni');
  return h('a', { class: 'card tap', href: '#/progressi/test' },
    cardHead('tendenza', 'Sto diventando un atleta migliore?', { tint: 't-gym', when: 'ultimi 3 mesi' }),
    h('h3', null, l.titolo),
    h('p', { class: 'mt-1', style: 'line-height:1.45' }, l.testo),
    etichette.length ? h('div', { class: 'tags mt-3' }, etichette) : null,
    vecchio ? h('p', { class: 'foot mt-2' }, `L'ultimo test è del ${formatDate(ultimi)}: per rispondere serve ripeterli di tanto in tanto.`) : null,
    h('p', { class: 'foot mt-2' }, 'Solo test registrati dello stesso tipo e con lo stesso metodo. Tocca per i dettagli.'));
}

// Analisi dei test nel periodo (la parte «Sto diventando un atleta migliore?» della scheda Test di Progressi):
// restituisce i due blocchi da mettere nella pagina, il selettore del periodo e il corpo.
export async function analisi(ctx, query) {
  const { repo } = ctx;
  const [tests, customTypes, exercises, profHist, profile, data] = await Promise.all([repo.listTests(), repo.testTypes(), repo.listExercises({ withArchived: true }), repo.profileHistory(), repo.getProfile(), loadData(repo)]);
  const types = customTypes;
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  let periodo = PERIODI.some(([k]) => k === query?.get('p')) ? query.get('p') : '3M';
  const corpo = h('div');
  const selettore = segmented(PERIODI.map(([k, l]) => [k, l]), periodo, (v) => { periodo = v; window.history.replaceState(null, '', `#/progressi/test?p=${v}`); disegna(); }, 'Periodo', { piccolo: true });

  function disegna() {
    const oggi = dateStr();
    const giorni = PERIODI.find(([k]) => k === periodo)[2];
    const from = addDays(oggi, -giorni);
    const pesi = pesiDaStorico(profHist, profile.pesoKg);
    const conf = confrontoTest({ tests, types, from, to: oggi, events: data.events, pesi });
    const plan = planFor(data, from, oggi, oggi);
    const costanza = adherence(plan.items, from, oggi, oggi);
    const l = lettura(conf, { costanza: costanza.planned ? { previste: costanza.planned, svolte: costanza.completed + costanza.partial } : null, periodoGiorni: giorni });
    const blocchi = [];

    blocchi.push(h('div', { class: 'card' }, cardHead('tendenza', l.titolo, { tint: 't-gym' }),
      h('p', { style: 'line-height:1.45' }, l.testo),
      h('ul', { class: 'foot pl-4', style: 'margin:var(--sp-2) 0 0' }, l.limiti.map((x) => h('li', null, x)))));

    if (!tests.length) {
      blocchi.push(empty('cronometro', 'Nessun test registrato', 'Registra salti, sprint, cambi di direzione e prove di forza, sempre con lo stesso metodo: così si possono confrontare nel tempo.', h('a', { class: 'btn primary', href: '#/progressi/test?nuovo=1' }, 'Registra un test')));
      replace(corpo, ...blocchi);
      return;
    }

    for (const [cap, def] of Object.entries(CAPACITA)) {
      const voci = conf.filter((c) => c.capacita === cap);
      if (!voci.length) continue;
      blocchi.push(section(def.label, {}, list(...voci.map((c) => {
        const t = types.find((x) => x.id === c.typeId);
        const [etichetta] = STATO[c.stato];
        const titolo = `${c.label}${c.side ? ` (${c.side === 'dx' ? 'destra' : 'sinistra'})` : ''}${c.exerciseId ? ` · ${exMap.get(c.exerciseId)?.name || c.exerciseId}${c.reps ? ` × ${c.reps}` : ''}` : ''}`;
        const dettaglio = c.ultimo
          ? (c.base && c.pct != null
            ? `${formatTestValue(c.base.value, t)} (${formatDate(c.base.date)}) → ${formatTestValue(c.ultimo.value, t)} (${formatDate(c.ultimo.date)}) · ${c.pct > 0 ? '+' : ''}${num(c.pct)}%`
            : `${formatTestValue(c.ultimo.value, t)} · ${formatDate(c.ultimo.date)}`)
          : '';
        const rel = c.relativa ? ` · rispetto al peso: ${num(c.relativa.da, 2)} → ${num(c.relativa.a, 2)} volte il peso corporeo (${c.relativa.pct > 0 ? '+' : ''}${num(c.relativa.pct)}%)` : '';
        return cell({ title: titolo, sub: `${dettaglio}${rel}${c.note?.length ? ` · ${c.note.join(' ')}` : ''}`, right: h('span', { class: 'row gap-2' }, c.valori.length >= 2 ? sparkline(c.valori.map((x) => x.value), 'var(--c-test)') : null, h('span', { class: 'tag' }, etichetta)), href: `#/progressi/test/${encodeURIComponent(c.key)}` });
      })), groupF(def.label === 'Accelerazione e velocità' ? 'Sprint di 10 e 20 m misurano l\'accelerazione. La velocità massima richiede uno sprint lanciato: puoi aggiungerlo come test tuo.' : 'Si confronta l\'ultimo risultato del periodo con quello precedente, solo se lo stesso test, lo stesso lato e lo stesso metodo di misura.')));
    }

    const lati = differenzaLati(tests, types, { from, to: oggi });
    if (lati.length) blocchi.push(section('Differenza tra i lati', {}, list(...lati.map((x) => cell({ title: x.label, sub: `Destra ${num(x.dx, x.dec)} ${x.unit} · Sinistra ${num(x.sx, x.dec)} ${x.unit} · ${formatDate(x.date)}`, value: `${num(x.diffPct)}%`, chevron: false }))),
      groupF('È una descrizione: l\'app non dice se la differenza è un problema. Se hai dolore o dubbi, parlane con un professionista sanitario.', { visibile: true })));

    const fs = forzaStimata({ workouts: data.workouts, exMap, from, to: oggi, today: oggi }).slice(0, 8);
    if (fs.length) {
      blocchi.push(section('Forza stimata dalle sedute', {}, list(...fs.map((x) => cell({ title: x.nome, sub: `${kgFmt(x.da)} → ${kgFmt(x.a)} kg (${x.pct > 0 ? '+' : ''}${num(x.pct)}%) · ${x.n} ${x.n === 1 ? 'seduta' : 'sedute'} · affidabilità ${x.affidabilita}`, right: h('span', { class: 'tag' }, STATO[x.stato][0]), href: `#/progressi/esercizio/${x.exerciseId}` }))),
        groupF('È una STIMA dalle serie normali (con RPE o RIR se registrati), non un massimale misurato: non si confronta con le prove di forza.', { visibile: true })));
    }

    blocchi.push(section('Costanza in palestra', {}, list(cell({ title: 'Sedute svolte', value: costanza.planned ? `${costanza.completed + costanza.partial} su ${costanza.planned}` : '—', sub: costanza.planned ? 'Previste dalla scheda nel periodo; una seduta saltata non si recupera.' : 'Scegli i giorni nella scheda per vedere la costanza.', chevron: false }))));
    const ultimi = tests.length ? tests.reduce((a, t) => (t.date > a ? t.date : a), '') : null;
    if (ultimi && daysBetween(ultimi, oggi) > p('prestazione.testVecchioGiorni')) blocchi.push(notice('info', `L'ultimo test è del ${formatDate(ultimi)}: per rispondere serve ripeterli di tanto in tanto.`));
    replace(corpo, ...blocchi);
  }
  disegna();
  return [selettore, corpo];
}
