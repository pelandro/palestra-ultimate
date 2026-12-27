// «Com'è andata»: resoconto di una scheda in un periodo (core/resoconto.js). Descrive ciò che è stato registrato, senza voti né cause.
// Si apre dal dettaglio della scheda e compare in forma breve quando si cambia scheda attuale.
import { testoVariazione } from '../core/progressione.js';
import { h, icon, page, section, list, cell, segmented, groupF, notice, empty, openSheet, sheetBar, cardHead, info, elencoConResto, numeri } from './kit.js';
import { replace } from './dom.js';
import { resocontoPeriodo, periodoScheda } from '../core/resoconto.js';
import { formatDate, formatShort, dateStr, addDays, weekStart, capitalize } from '../core/dates.js';
import { isCounted, kgFmt } from '../core/calc.js';
import { volumeSvolto } from '../core/volume.js';
import { barChart, barreOrizzontali } from './chart.js';
import { loadData } from './azioni.js';

const fmtN = (v, dec = 1) => (dec > 1 ? String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',') : kgFmt(v)); // kgFmt si ferma a un decimale: i test ne vogliono due
const ESITO = { 'in-linea': 'in linea con', 'piu-alta': 'più alta di', 'piu-bassa': 'più bassa di' };
// (0.42.0) etichette corte: stanno su una riga anche a 320 px (il periodo esatto è scritto nell'intestazione delle Sedute)
const PERIODI = [['tutto', 'Tutto'], ['8', '8 settimane'], ['4', '4 settimane']];

// Carica tutto ciò che serve a calcolare il resoconto di una scheda.
export async function datiResoconto(ctx) {
  const { repo } = ctx;
  const [data, exercises, tests, testTypes] = await Promise.all([loadData(repo), repo.listExercises({ withArchived: true }), repo.listTests(), repo.testTypes()]);
  return { ...data, exercises, tests, testTypes };
}

export function calcolaResoconto(dati, program, { settimane = null } = {}) {
  const oggi = dateStr();
  const intero = periodoScheda(program, dati.workouts, oggi);
  if (!intero) return null;
  const from = settimane ? (addDays(intero.to, -(settimane * 7 - 1)) > intero.from ? addDays(intero.to, -(settimane * 7 - 1)) : intero.from) : intero.from;
  return { intero, r: resocontoPeriodo({ program, programs: dati.programs, workouts: dati.workouts, events: dati.events, exercises: dati.exercises, tests: dati.tests, testTypes: dati.testTypes, recovery: dati.recovery, garmin: dati.garmin, from, to: intero.to, today: oggi }) };
}

// Righe di testo del resoconto, in parole semplici (usate nella schermata breve e nella lunga).
const pctTesto = (v) => (v == null ? null : v ? `${v > 0 ? '+' : '−'}${fmtN(Math.abs(v))}%` : '=');
// «70 → 87,5 kg»: il massimale stimato si dice sempre stimato, le altre misure si capiscono dall'unità
const daA = (e) => `${e.metrica === 'massimale stimato' ? 'stimato: ' : ''}${e.primo === e.ultimo ? fmtN(e.ultimo) : `${fmtN(e.primo)} → ${fmtN(e.ultimo)}`} ${e.unita}`;
function righeEsercizio(e) {
  const sub = [e.primo !== undefined ? daA(e) : 'una seduta sola', e.saltato ? `saltato ${e.saltato} ${e.saltato === 1 ? 'volta' : 'volte'}` : null].filter(Boolean).join(' · ');
  return cell({ title: e.nome, sub, value: e.primo !== undefined ? pctTesto(e.pct) : null, href: `#/progressi/esercizio/${e.exerciseId}` });
}

export async function view(ctx, { id, query }) {
  const { repo } = ctx;
  const prog = await repo.getProgram(id);
  const root = page({ title: 'Com\'è andata', sub: prog?.name, back: { href: `#/schede/${id}`, label: 'Scheda' } });
  if (!prog) { root.append(empty('info', 'Scheda non trovata', '')); return root; }
  const dati = await datiResoconto(ctx);
  const intero = periodoScheda(prog, dati.workouts, dateStr());
  if (!intero) { root.append(empty('schede', 'Nessun dato', 'Questa scheda non è ancora stata seguita: dopo le prime sedute qui trovi com\'è andata.')); return root; }
  let sel = ['8', '4'].includes(query?.get('s')) ? query.get('s') : 'tutto';
  const corpo = h('div');
  root.append(h('p', { class: 'muted row gap-1', style: 'margin:0 var(--sp-1) var(--sp-3)' }, h('span', null, 'Descrive ciò che hai registrato, senza voti né cause.'),
    info('Com\'è andata', `La scheda è stata seguita dal ${formatDate(intero.from)} al ${formatDate(intero.to)}. Il resoconto descrive ciò che hai registrato: non dà voti e non dice perché le cose sono andate così. Il riscaldamento non conta e i dati mancanti non si stimano.`)),
    segmented(PERIODI, sel, (v) => { sel = v; history.replaceState(null, '', `#/schede/${id}/resoconto${v === 'tutto' ? '' : `?s=${v}`}`); disegna(); }, 'Periodo', { piccolo: true }), corpo);

  function disegna() {
    const c = calcolaResoconto(dati, prog, { settimane: sel === 'tutto' ? null : Number(sel) });
    const r = c.r;
    const blocchi = [];
    const exMap = new Map(dati.exercises.map((e) => [e.id, e]));
    // sedute
    const s = r.sedute;
    blocchi.push(h('div', { class: 'card' }, cardHead('schede', 'Sedute', { tint: 't-gym', when: `${formatShort(r.periodo.from)} – ${formatShort(r.periodo.to)}` }),
      h('div', { class: 'big' }, String(s.svolte + s.parziali), h('small', null, s.svolte + s.parziali === 1 ? ' seduta svolta' : ' sedute svolte')),
      // (0.42.0) la costanza sta nella stessa riga: prima ripeteva in una frase il numero appena scritto in grande
      h('p', { class: 'foot mt-1' }, [s.previste ? `${s.previsteSvolte} delle ${s.previste} previste (${s.costanzaPct}%)` : null, s.parziali ? `${s.parziali} parziali` : null, s.saltate ? `${s.saltate} saltate` : null, s.fuoriScheda ? `${s.fuoriScheda} fuori scheda` : null, s.allaSettimana ? `${fmtN(s.allaSettimana)} a settimana` : null].filter(Boolean).join(' · ') || ' ')));
    // volume, con le serie per settimana
    if (!r.vuoto) {
      const svolte = dati.workouts.filter((w) => w.source?.programId === prog.id && isCounted(w));
      const settimane = [];
      for (let d = weekStart(r.periodo.from); d <= r.periodo.to && settimane.length < 60; d = addDays(d, 7)) settimane.push(d);
      const punti = settimane.map((d) => ({ label: formatShort(d), sub: `Settimana del ${formatDate(d)}`, segments: [{ v: volumeSvolto(svolte, exMap, d, addDays(d, 6)).serie, color: 'var(--g-palestra)' }] }));
      blocchi.push(h('div', { class: 'card' }, cardHead('progressi', 'Volume', { tint: 't-gym', info: 'Serie di lavoro svolte (riscaldamento escluso; nei lavori unilaterali per lato).' }),
        // (0.44.0) un solo numero grande: con il grafico è la media a settimana (la stessa della linea «media»), il totale va sotto
        punti.length >= 2 ? null : h('div', { class: 'big' }, fmtN(r.volume.serie, 0), h('small', null, ' serie di lavoro')),
        punti.length >= 2 ? null : h('p', { class: 'foot mt-1' }, `${fmtN(r.volume.serieASettimana)} a settimana`),
        punti.length >= 2 ? h('div', { class: 'mt-2' }, barChart(punti, { unit: 'serie', avg: r.volume.serieASettimana, summary: { k: 'Media a settimana', v: fmtN(r.volume.serieASettimana), unit: 'serie', d: `${fmtN(r.volume.serie, 0)} serie di lavoro in tutto` }, describe: 'Serie di lavoro per settimana' })) : null,
        // per muscolo: barre orizzontali dalla stessa base (prima solo numeri in colonna, difficili da confrontare)
        r.volume.muscoli.length ? h('div', { class: 'mt-4' }, h('div', { class: 'fs-foot fw-6 muted' }, 'Serie a settimana per muscolo'),
          barreOrizzontali(r.volume.muscoli.slice(0, 8).map((g) => ({ nome: g.nome, valore: g.serieASettimana, testo: fmtN(g.serieASettimana) })), { describe: 'Serie a settimana per muscolo' })) : null,
      ));
      const f = r.sforzo;
      blocchi.push(h('div', { class: 'card' }, cardHead('fiamma', 'Sforzo medio', { tint: 't-torneo' }),
        f.rpeMedioSerie || f.rpeMedioSeduta || f.durataMediaMin ? h('div', { class: 'mt-2' }, numeri(['RPE delle serie', f.rpeMedioSerie ? fmtN(f.rpeMedioSerie) : null], ['RPE delle sedute', f.rpeMedioSeduta ? fmtN(f.rpeMedioSeduta) : null], ['Durata', f.durataMediaMin ? String(f.durataMediaMin) : null, 'min'])) : h('p', { class: 'muted' }, 'Nessun RPE o durata registrati.'),
        r.carico.palestra || r.carico.sport ? h('p', { class: 'foot mt-3' }, `Carico (RPE × minuti): palestra ${fmtN(r.carico.palestra, 0)}${r.carico.sport ? `, fuori palestra ${fmtN(r.carico.sport, 0)}${r.carico.stimato ? ` (di cui stimato ${fmtN(r.carico.stimato, 0)})` : ''}` : ''}.${r.carico.senzaDati ? ` ${r.carico.senzaDati} allenamenti senza sforzo o durata non sono conteggiati.` : ''}`) : null));
    }
    // esercizi
    if (r.esercizi.length) {
      blocchi.push(section('Esercizi', { info: 'Per ogni esercizio la media delle prime tre e delle ultime tre sedute del periodo (con meno di sei sedute se ne usano meno), così una giornata buona o storta non cambia il risultato. Sempre con la stessa misura: il carico più alto in kg, le ripetizioni della serie migliore o la durata più lunga. A destra la differenza.' }, elencoConResto(r.esercizi.map(righeEsercizio), 'Mostra tutti', 8),
        r.eserciziSaltati.length ? groupF(`Saltati sempre: ${r.eserciziSaltati.map((x) => x.nome).join(', ')}.`) : null));
    }
    // test
    if (r.test.length) blocchi.push(section('Test atletici', { info: 'Si confrontano solo risultati dello stesso test, con lo stesso protocollo e lo stesso lato.' }, list(...r.test.map((t) => cell({ title: `${t.test}${t.lato ? ` (${t.lato === 'dx' ? 'destra' : 'sinistra'})` : ''}`, sub: t.da !== null && t.stato !== 'dati-insufficienti' ? `${fmtN(t.da, 2)} → ${fmtN(t.a, 2)} ${t.unita}` : t.stato === 'protocollo-diverso' ? 'Protocolli diversi: non confrontabili' : `${fmtN(t.a, 2)} ${t.unita} · un solo risultato`, value: t.da !== null && t.stato !== 'dati-insufficienti' ? pctTesto(t.pct) : null, chevron: false })))));
    // recupero
    const rec = r.recupero;
    if (rec.sensazioni || rec.orologio.length) {
      const righe = [];
      if (rec.sensazioni) righe.push(cell({ title: 'Le tue sensazioni', sub: `${rec.sensazioni.giorni} giorni · ${['sonno', 'stanchezza', 'indolenzimento', 'recupero'].filter((k) => rec.sensazioni[k] !== undefined).map((k) => `${{ sonno: 'sonno', stanchezza: 'stanchezza', indolenzimento: 'indolenzimento', recupero: 'recupero' }[k]} ${fmtN(rec.sensazioni[k])}/5`).join(' · ')}`, chevron: false }));
      // (0.44.0) la media a destra come numero; ciò che vale per tutte le righe (giorni con il dato, confronto non possibile) una volta sola sotto
      const stessiGiorni = rec.orologio.length > 1 && rec.orologio.every((o) => o.giorni === rec.orologio[0].giorni);
      const senzaConfronto = rec.orologio.filter((o) => o.confronto.stato !== 'confronto').length;
      const u = (o, v) => `${fmtN(v, o.dec)}${o.unita ? ` ${o.unita}` : ''}`;
      for (const o of rec.orologio) {
        const c2 = o.confronto;
        const sub = [c2.stato === 'confronto' ? `${capitalize(ESITO[c2.esito])} quella dei giorni prima (${u(o, c2.mediaBase)})` : null, stessiGiorni ? null : `media di ${o.giorni} giorni`].filter(Boolean).join(' · ');
        righe.push(cell({ title: o.nome, sub: sub || null, value: u(o, o.media), chevron: false }));
      }
      const notaOrologio = rec.orologio.length ? [stessiGiorni ? `Orologio: media di ${rec.orologio[0].giorni} giorni con il dato.` : 'Orologio: media dei giorni con il dato.', senzaConfronto ? (senzaConfronto === rec.orologio.length ? 'Prima del periodo non ci sono abbastanza giorni per un confronto.' : 'Dove non c\'è il confronto, prima del periodo mancano abbastanza giorni.') : null].filter(Boolean).join(' ') : null;
      blocchi.push(section('Recupero', { info: 'Sensazioni scritte da te e numeri dell\'orologio, nello stesso periodo. Descrizione: non dicono se stai bene o male né come allenarti.' }, list(...righe), notaOrologio ? groupF(notaOrologio, { visibile: true }) : null));
    }
    // variazioni
    if (r.variazioni.length) blocchi.push(section('Variazioni alla scheda', {}, list(...r.variazioni.map((v) => cell({ title: testoVariazione(v, exMap), sub: `${formatDate(v.data)} · ${v.motivo}`, chevron: false })))));
    if (r.note.length) blocchi.push(...r.note.map((n) => notice('info', n)));
    blocchi.push(h('a', { class: 'btn gray block mt-3', href: '#/schede/claude' }, icon('lampadina'), 'Chiedi una nuova scheda a Claude'));
    replace(corpo, ...blocchi);
  }
  disegna();
  return root;
}

// Cambiando scheda attuale: com'è andata quella che si lascia, in breve. Restituisce 'cambia' | 'annulla'.
export async function resocontoPrimaDelCambio(ctx, daLasciare, nuova) {
  const dati = await datiResoconto(ctx);
  const c = calcolaResoconto(dati, daLasciare);
  if (!c || c.r.vuoto) return 'cambia'; // mai seguita: niente da mostrare
  const r = c.r;
  return new Promise((resolve) => {
    let deciso = false;
    openSheet((close) => {
      const fine = (v) => { deciso = true; resolve(v); close(); };
      const progressi = r.esercizi.filter((e) => e.pct !== undefined && e.pct !== null).slice(0, 3);
      return h('div', null, sheetBar(`Com'è andata «${daLasciare.name}»`, { onCancel: () => close() }),
        h('p', { class: 'muted mb-3' }, `Dal ${formatDate(r.periodo.from)} al ${formatDate(r.periodo.to)}. Stai passando a «${nuova.name}»: la scheda che lasci resta nello storico.`),
        list(
          cell({ icon: 'schede', tint: 't-gym', title: `${r.sedute.svolte + r.sedute.parziali} sedute svolte`, sub: r.sedute.previste ? `${r.sedute.previsteSvolte} delle ${r.sedute.previste} previste (${r.sedute.costanzaPct}%)` : 'Giorni non scelti: sedute previste non note', chevron: false }),
          cell({ icon: 'progressi', tint: 't-gym', title: `${fmtN(r.volume.serie, 0)} serie di lavoro`, sub: `${fmtN(r.volume.serieASettimana)} a settimana${r.sforzo.rpeMedioSerie ? ` · RPE medio ${fmtN(r.sforzo.rpeMedioSerie)}` : ''}`, chevron: false }),
          ...progressi.map((e) => cell({ icon: 'tendenza', tint: 't-gym', title: e.nome, sub: daA(e), value: pctTesto(e.pct), chevron: false }))),
        h('div', { class: 'stack mt-4' },
          h('a', { class: 'btn gray block', href: `#/schede/${daLasciare.id}/resoconto`, onClick: () => fine('annulla') }, 'Vedi il resoconto completo'),
          h('button', { class: 'btn primary block', onClick: () => fine('cambia') }, `Passa a «${nuova.name}»`),
          h('button', { class: 'btn plain block', onClick: () => fine('annulla') }, 'Annulla')));
    }, { label: 'Com\'è andata la scheda', onClose: () => { if (!deciso) resolve('annulla'); } });
  });
}
