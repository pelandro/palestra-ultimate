// «Sto diventando un atleta migliore per giocare a Ultimate?» Solo ciò che l'app misura davvero: test confrontabili,
// forza stimata dalle sedute, differenza tra i lati e costanza in palestra, uno accanto all'altro e senza dire che uno
// causa l'altro. Non misura il gioco, la velocità massima né le decisioni in campo.
import { h, section, list, cell, empty, segmented, groupF, notice, cardHead, elencoConResto } from './kit.js';
import { replace } from './dom.js';
import { formatTestValue } from '../core/testAtletici.js';
import { confrontoTest, differenzaLati, forzaStimata, lettura, pesiDaStorico, CAPACITA, capacitaDi } from '../core/prestazione.js';
import { adherence } from '../core/pianificazione.js';
import { addDays, dateStr, formatDate, formatShort, daysBetween } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { loadData, planFor } from './azioni.js';
import { p } from '../core/parametri.js';

const PERIODI = [['3M', '3 mesi', 91], ['6M', '6 mesi', 182], ['A', '1 anno', 365]];
const STATO = {
  migliorato: ['↑ Migliorato', 't-gym'], peggiorato: ['↓ Peggiorato', 't-danger'], stabile: ['= Entro la variabilità', 't-gray'],
  'protocollo-diverso': ['≠ Protocollo diverso', 't-info'], 'metodo-mancante': ['Metodo da confermare', 't-info'], 'dati-insufficienti': ['… Un solo risultato', 't-gray'], 'nessun-dato-nel-periodo': ['Nessun test nel periodo', 't-gray'],
};
const num = (n, dec = 1) => String(Math.round(n * 10 ** dec) / 10 ** dec).replace('.', ',');
// (0.42.0) Lo stato in poco spazio: la freccia dice da che parte va il numero, il colore se è un passo avanti (verde), indietro
// (rosso) o entro la variabilità (grigio, «=»). Negli sprint un tempo più basso è verde con la freccia in giù.
// Gli stati senza confronto si scrivono nella riga; l'etichetta completa resta per i lettori di schermo.
const COLORE = { migliorato: 'up', peggiorato: 'down', stabile: 'flat' };
function statoBreve(stato, pct) {
  const [etichetta] = STATO[stato];
  if (!COLORE[stato] || pct == null) return h('span', { class: 'tag' }, etichetta);
  const parola = etichetta.replace(/^[↑↓=]\s*/, ''); // «Migliorato»: la freccia la mette già la variazione
  const segno = pct > 0 ? '+' : '';
  const freccia = stato === 'stabile' ? '=' : pct > 0 ? '↑' : '↓';
  return h('span', { class: `delta ${COLORE[stato]}`, title: parola, 'aria-label': `${parola}, ${segno}${num(pct)}%` }, `${freccia} ${segno}${num(pct)}%`);
}
// Serie di test che compaiono nell'analisi per capacità: le altre (test tuoi senza capacità) restano in «Altri test».
export const inAnalisi = (typeId) => capacitaDi(typeId) in CAPACITA;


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
  // nel Riepilogo basta il titolo della lettura: i conteggi, i limiti e i dettagli stanno nella scheda Test
  const ultimi = tests.length ? tests.reduce((a, t) => (t.date > a ? t.date : a), '') : null;
  const vecchio = ultimi && daysBetween(ultimi, oggi) > p('prestazione.testVecchioGiorni');
  // (0.42.0) una riga in cima al Riepilogo: la risposta come titolo, la domanda sotto; i dettagli sono nella scheda Test
  return list(cell({ icon: 'tendenza', tint: 't-gym', title: l.titolo, sub: vecchio ? `Sto diventando un atleta migliore? · ultimo test del ${formatDate(ultimi)}: ripetili per rispondere` : 'Sto diventando un atleta migliore? · ultimi 3 mesi', href: '#/progressi/test' }));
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
      ...l.limiti.map((x) => h('p', { class: 'foot mt-2' }, x))));

    if (!tests.length) {
      blocchi.push(empty('cronometro', 'Nessun test registrato', 'Registra salti, sprint, cambi di direzione e prove di forza, sempre con lo stesso metodo: così si possono confrontare nel tempo.', h('a', { class: 'btn primary', href: '#/progressi/test?nuovo=1' }, 'Registra un test')));
      replace(corpo, ...blocchi);
      return;
    }

    // un elenco solo, nell'ordine delle capacità: con un test per capacità quattro sezioni erano quattro titoli per quattro righe
    const righe = Object.keys(CAPACITA).flatMap((cap) => conf.filter((c) => c.capacita === cap)).map((c) => {
      const t = types.find((x) => x.id === c.typeId);
      const titolo = c.exerciseId ? `${exMap.get(c.exerciseId)?.name || c.exerciseId}${c.reps ? ` × ${c.reps}` : ''}` : `${c.label}${c.side ? ` (${c.side === 'dx' ? 'destra' : 'sinistra'})` : ''}`;
      const confrontabile = COLORE[c.stato] && c.base && c.pct != null;
      const parti = [c.exerciseId ? c.label : null, !c.ultimo ? null : confrontabile ? `da ${formatTestValue(c.base.value, t)} (${formatShort(c.base.date)})` : formatShort(c.ultimo.date),
        confrontabile ? null : STATO[c.stato][0].replace(/^[≠…]\s*/, '').toLowerCase(),
        c.relativa ? `rispetto al peso: ${num(c.relativa.da, 2)} → ${num(c.relativa.a, 2)} volte il peso corporeo (${c.relativa.pct > 0 ? '+' : ''}${num(c.relativa.pct)}%)` : null,
        confrontabile ? c.note?.join(' ') : null];
      return cell({ title: titolo, sub: parti.filter(Boolean).join(' · '), value: c.ultimo ? formatTestValue(c.ultimo.value, t) : null, right: confrontabile ? statoBreve(c.stato, c.pct) : null, href: `#/progressi/test/${encodeURIComponent(c.key)}` });
    });
    if (righe.length) blocchi.push(section('I tuoi test', { info: ['Si confronta l\'ultimo risultato del periodo con quello precedente, solo se sono lo stesso test, lo stesso lato e lo stesso metodo di misura.', 'La freccia dice se il numero sale o scende; il verde che è un passo avanti (negli sprint un tempo più basso).', 'Sprint di 10 e 20 m misurano l\'accelerazione. La velocità massima richiede uno sprint lanciato.'] }, list(...righe)));

    const lati = differenzaLati(tests, types, { from, to: oggi });
    if (lati.length) blocchi.push(section('Differenza tra i lati', {}, list(...lati.map((x) => cell({ title: x.label, sub: `Destra ${num(x.dx, x.dec)} ${x.unit} · Sinistra ${num(x.sx, x.dec)} ${x.unit} · ${formatDate(x.date)}`, value: `${num(x.diffPct)}%`, chevron: false }))),
      groupF('È una descrizione: l\'app non dice se la differenza è un problema. Se hai dolore o dubbi, parlane con un professionista sanitario.', { visibile: true })));

    const fs = forzaStimata({ workouts: data.workouts, exMap, from, to: oggi, today: oggi }).slice(0, 8);
    if (fs.length) {
      // (0.44.0) l'affidabilità uguale per tutti si scrive una volta sotto l'elenco, non su ogni riga
      const stessa = fs.every((x) => x.affidabilita === fs[0].affidabilita);
      blocchi.push(section('Forza stimata dalle sedute', {}, elencoConResto(fs.map((x) => cell({ title: x.nome, sub: `da ${kgFmt(x.da)} kg · ${x.n} ${x.n === 1 ? 'seduta' : 'sedute'}${stessa ? '' : ` · affidabilità ${x.affidabilita}`}`, value: `${kgFmt(x.a)} kg`, right: statoBreve(x.stato, x.pct), href: `#/progressi/esercizio/${x.exerciseId}` })), 'Tutti', 4),
        // l'avvertenza «è una stima» resta scritta: è ciò che distingue questi numeri dalle prove
        groupF(`Stima dalle serie normali, non un massimale misurato.${stessa ? ` Affidabilità ${fs[0].affidabilita}.` : ''}`, { visibile: true })));
    }

    // (0.42.0) la costanza è già nella lettura qui sopra e nella Presenza del Riepilogo: niente sezione ripetuta
    const ultimi = tests.length ? tests.reduce((a, t) => (t.date > a ? t.date : a), '') : null;
    if (ultimi && daysBetween(ultimi, oggi) > p('prestazione.testVecchioGiorni')) blocchi.push(notice('info', `L'ultimo test è del ${formatDate(ultimi)}: per rispondere serve ripeterli di tanto in tanto.`));
    replace(corpo, ...blocchi);
  }
  disegna();
  return [selettore, corpo];
}
