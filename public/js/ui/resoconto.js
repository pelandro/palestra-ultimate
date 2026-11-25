// «Com'è andata»: resoconto di una scheda in un periodo (core/resoconto.js). Descrive ciò che è stato registrato, senza voti né cause.
// Si apre dal dettaglio della scheda e compare in forma breve quando si cambia scheda attuale.
import { h, icon, page, section, list, cell, segmented, groupF, notice, empty, openSheet, sheetBar, cardHead } from './kit.js';
import { replace } from './dom.js';
import { resocontoPeriodo, periodoScheda } from '../core/resoconto.js';
import { formatDate, formatShort, dateStr, addDays, weekStart } from '../core/dates.js';
import { isCounted } from '../core/calc.js';
import { volumeSvolto } from '../core/volume.js';
import { barChart, sparkline } from './chart.js';
import { loadData } from './azioni.js';

const fmtN = (v, dec = 1) => String(Math.round(v * 10 ** dec) / 10 ** dec).replace('.', ',');
const ESITO = { 'in-linea': 'in linea con', 'piu-alta': 'più alta di', 'piu-bassa': 'più bassa di' };
const PERIODI = [['tutto', 'Tutto il periodo'], ['8', 'Ultime 8 sett.'], ['4', 'Ultime 4 sett.']];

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
function righeEsercizio(e) {
  const sub = e.primo !== undefined
    ? `${e.metrica}: ${fmtN(e.primo)} → ${fmtN(e.ultimo)} ${e.unita}${e.pct !== null && e.pct !== undefined ? ` (${e.pct > 0 ? '+' : e.pct < 0 ? '−' : ''}${fmtN(Math.abs(e.pct))}%)` : ''} · ${e.sedute} sedute`
    : `${e.sedute} ${e.sedute === 1 ? 'seduta' : 'sedute'}: servono almeno 2 per vedere come è cambiato`;
  return cell({ title: e.nome, sub: e.saltato ? `${sub} · saltato ${e.saltato} ${e.saltato === 1 ? 'volta' : 'volte'}` : sub, right: e.serie && e.serie.length >= 2 ? sparkline(e.serie) : null, chevron: false, href: `#/progressi/esercizio/${e.exerciseId}` });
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
  root.append(h('p', { class: 'muted', style: 'margin:0 var(--sp-1) var(--sp-3)' }, `Dal ${formatDate(intero.from)} al ${formatDate(intero.to)}. Descrive ciò che hai registrato: non dà voti e non dice perché le cose sono andate così.`),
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
      h('p', { class: 'foot mt-1' }, [s.parziali ? `${s.parziali} parziali` : null, s.saltate ? `${s.saltate} saltate` : null, s.fuoriScheda ? `${s.fuoriScheda} fuori scheda` : null, s.allaSettimana ? `${fmtN(s.allaSettimana)} a settimana` : null].filter(Boolean).join(' · ') || ' '),
      s.previste ? h('p', { class: 'mt-2' }, `Costanza: ${s.previsteSvolte} su ${s.previste} previste (${s.costanzaPct}%).`) : h('p', { class: 'foot mt-2' }, 'La scheda non aveva giorni scelti: non si sa quante sedute erano previste.')));
    // volume, con le serie per settimana
    if (!r.vuoto) {
      const svolte = dati.workouts.filter((w) => w.source?.programId === prog.id && isCounted(w));
      const settimane = [];
      for (let d = weekStart(r.periodo.from); d <= r.periodo.to && settimane.length < 60; d = addDays(d, 7)) settimane.push(d);
      const punti = settimane.map((d) => ({ label: formatShort(d), sub: `Settimana del ${formatDate(d)}`, segments: [{ v: volumeSvolto(svolte, exMap, d, addDays(d, 6)).serie, color: 'var(--c-gym)' }] }));
      blocchi.push(h('div', { class: 'card' }, cardHead('progressi', 'Volume', { tint: 't-gym' }),
        h('p', null, `${fmtN(r.volume.serie, 0)} serie di lavoro in tutto, ${fmtN(r.volume.serieASettimana)} a settimana.`),
        punti.length >= 2 ? barChart(punti, { unit: 'serie', avg: true, summary: { k: 'Serie di lavoro', v: fmtN(r.volume.serie, 0), unit: 'serie', d: 'per settimana' }, describe: 'Serie di lavoro per settimana' }) : null,
        r.volume.gruppi.length ? h('div', { class: 'mt-3' }, ...r.volume.gruppi.slice(0, 8).map((g) => h('div', { class: 'row between', style: 'padding:var(--sp-1) 0' }, h('span', null, g.nome), h('b', { class: 'num' }, `${fmtN(g.serieASettimana)} serie/sett.`)))) : null,
        h('p', { class: 'foot mt-2' }, 'Serie di lavoro svolte (riscaldamento escluso; nei lavori unilaterali per lato).')));
      const f = r.sforzo;
      blocchi.push(h('div', { class: 'card' }, cardHead('fiamma', 'Sforzo', { tint: 't-torneo' }),
        f.rpeMedioSerie || f.rpeMedioSeduta || f.durataMediaMin ? h('p', null, [f.rpeMedioSerie ? `RPE medio delle serie ${fmtN(f.rpeMedioSerie)}` : null, f.rpeMedioSeduta ? `RPE medio delle sedute ${fmtN(f.rpeMedioSeduta)}` : null, f.durataMediaMin ? `durata media ${f.durataMediaMin} min` : null].filter(Boolean).join(' · ')) : h('p', { class: 'muted' }, 'Nessun RPE o durata registrati.'),
        r.carico.palestra || r.carico.sport ? h('p', { class: 'foot mt-2' }, `Carico registrato (RPE × minuti): palestra ${fmtN(r.carico.palestra, 0)}${r.carico.sport ? `, Ultimate e gare ${fmtN(r.carico.sport, 0)}${r.carico.stimato ? ` (di cui stimato ${fmtN(r.carico.stimato, 0)})` : ''}` : ''}.${r.carico.senzaDati ? ` ${r.carico.senzaDati} allenamenti senza sforzo o durata non sono conteggiati.` : ''}`) : null));
    }
    // esercizi
    if (r.esercizi.length) {
      const visibili = r.esercizi.slice(0, 8); const altri = r.esercizi.slice(8);
      const altriBox = h('div', { class: 'mt-3', hidden: true }, altri.length ? list(...altri.map(righeEsercizio)) : null);
      blocchi.push(section('Esercizi', {}, list(...visibili.map(righeEsercizio)), altriBox,
        altri.length ? h('button', { class: 'btn sm plain pl-1 mt-2', 'aria-expanded': 'false', onClick: (ev) => { altriBox.hidden = !altriBox.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!altriBox.hidden)); ev.currentTarget.textContent = altriBox.hidden ? `Mostra tutti (${r.esercizi.length})` : 'Mostra meno'; } }, `Mostra tutti (${r.esercizi.length})`) : null,
        groupF('Per ogni esercizio il valore migliore della prima e dell\'ultima seduta del periodo, sempre con la stessa misura (carico, ripetizioni o durata).'),
        r.eserciziSaltati.length ? groupF(`Saltati sempre: ${r.eserciziSaltati.map((x) => x.nome).join(', ')}.`) : null));
    }
    // test
    if (r.test.length) blocchi.push(section('Test atletici', {}, list(...r.test.map((t) => cell({ title: `${t.test}${t.lato ? ` (${t.lato === 'dx' ? 'destra' : 'sinistra'})` : ''}`, sub: t.da !== null && t.stato !== 'dati-insufficienti' ? `${fmtN(t.da, 2)} → ${fmtN(t.a, 2)} ${t.unita}${t.pct !== null ? ` (${t.pct > 0 ? '+' : t.pct < 0 ? '−' : ''}${fmtN(Math.abs(t.pct))}%)` : ''}` : t.stato === 'protocollo-diverso' ? 'Protocolli diversi: non confrontabili' : `${fmtN(t.a, 2)} ${t.unita} · un solo risultato`, chevron: false }))), groupF('Solo test dello stesso tipo e con lo stesso protocollo.')));
    // recupero
    const rec = r.recupero;
    if (rec.sensazioni || rec.orologio.length) {
      const righe = [];
      if (rec.sensazioni) righe.push(cell({ title: 'Le tue sensazioni', sub: `${rec.sensazioni.giorni} giorni · ${['sonno', 'stanchezza', 'indolenzimento', 'recupero'].filter((k) => rec.sensazioni[k] !== undefined).map((k) => `${{ sonno: 'sonno', stanchezza: 'stanchezza', indolenzimento: 'indolenzimento', recupero: 'recupero' }[k]} ${fmtN(rec.sensazioni[k])}/5`).join(' · ')}`, chevron: false }));
      for (const o of rec.orologio) {
        const c2 = o.confronto;
        righe.push(cell({ title: o.nome, sub: c2.stato === 'confronto' ? `Media ${fmtN(o.media, o.dec)}${o.unita ? ` ${o.unita}` : ''}: ${ESITO[c2.esito]} quella dei giorni prima (${fmtN(c2.mediaBase, o.dec)}${o.unita ? ` ${o.unita}` : ''}), su ${o.giorni} giorni` : `Media ${fmtN(o.media, o.dec)}${o.unita ? ` ${o.unita}` : ''} su ${o.giorni} giorni · senza abbastanza giorni prima per un confronto`, chevron: false }));
      }
      blocchi.push(section('Recupero', {}, list(...righe), groupF('Sensazioni scritte da te e numeri dell\'orologio, nello stesso periodo. Descrizione: non dicono se stai bene o male né come allenarti.')));
    }
    // variazioni
    if (r.variazioni.length) blocchi.push(section('Variazioni alla scheda', {}, list(...r.variazioni.map((v) => cell({ title: v.tipo === 'serie' ? `Serie: ${v.da} → ${v.a}` : `${v.da} → ${v.a}`, sub: `${formatDate(v.data)} · ${v.motivo}`, chevron: false })))));
    if (r.note.length) blocchi.push(...r.note.map((n) => notice('info', n)));
    blocchi.push(h('a', { class: 'btn gray block mt-3', href: '#/schede/claude' }, icon('lampadina'), 'Chiedi una nuova scheda a Claude'),
      groupF('Nella richiesta a Claude puoi includere questo resoconto e scegliere il periodo da analizzare.'));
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
          cell({ icon: 'schede', tint: 't-gym', title: `${r.sedute.svolte + r.sedute.parziali} sedute svolte`, sub: r.sedute.previste ? `Costanza ${r.sedute.previsteSvolte} su ${r.sedute.previste} previste (${r.sedute.costanzaPct}%)` : 'Giorni non scelti: sedute previste non note', chevron: false }),
          cell({ icon: 'progressi', tint: 't-gym', title: `${fmtN(r.volume.serie, 0)} serie di lavoro`, sub: `${fmtN(r.volume.serieASettimana)} a settimana${r.sforzo.rpeMedioSerie ? ` · RPE medio ${fmtN(r.sforzo.rpeMedioSerie)}` : ''}`, chevron: false }),
          ...progressi.map((e) => cell({ icon: 'tendenza', tint: 't-gym', title: e.nome, sub: `${e.metrica}: ${fmtN(e.primo)} → ${fmtN(e.ultimo)} ${e.unita} (${e.pct > 0 ? '+' : e.pct < 0 ? '−' : ''}${fmtN(Math.abs(e.pct))}%)`, chevron: false }))),
        h('div', { class: 'stack mt-4' },
          h('a', { class: 'btn gray block', href: `#/schede/${daLasciare.id}/resoconto`, onClick: () => fine('annulla') }, 'Vedi il resoconto completo'),
          h('button', { class: 'btn primary block', onClick: () => fine('cambia') }, `Passa a «${nuova.name}»`),
          h('button', { class: 'btn plain block', onClick: () => fine('annulla') }, 'Annulla')));
    }, { label: 'Com\'è andata la scheda', onClose: () => { if (!deciso) resolve('annulla'); } });
  });
}
