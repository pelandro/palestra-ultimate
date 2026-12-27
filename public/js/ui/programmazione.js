import { NOTA_CORREZIONE } from '../core/correzioneSerie.js';
import { controlliProgramma } from '../core/qualitaProgramma.js';
import { elencoControlli } from './controlli.js';
// Pezzi di interfaccia della programmazione: massimali (provato, stimato, ultimo usato), motivazione di una proposta,
// volume settimanale, revisione della progressione. Si usano i componenti di kit.js: niente stili inventati qui.
import { h, icon, cell, list, section, groupF, groupH, openSheet, sheetBar, notice } from './kit.js';
import { formatDate, dateStr, addDays, weekStart } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { CATEGORIE } from '../core/catalog.js';
import { volumePrevisto, volumeSvolto, volumeSettimane, volumePrevistoSettimana, previsteVsSvolte } from '../core/volume.js';
import { conflittiCalendario, faseDelGiorno, gareVicine } from '../core/fase.js';
import { adattamentoScheda } from '../core/adattamento.js';
import { TITOLI_DECISIONE } from '../core/stallo.js';
import { MUSCOLI } from '../core/muscoli.js';
import { volumeSostenuto } from '../core/sostenuto.js';
import { apriSettimana } from './settimana.js';
import { mappaVolume, NOTA_SCHEDA } from './mappaMuscoli.js';
import { barreOrizzontali } from './chart.js';
import { planInRange } from '../core/pianificazione.js';

const livello = { bassa: 'bassa', media: 'media', alta: 'alta' };
const kg = (n) => `${kgFmt(n)} kg`;

// Le tre cose distinte, ciascuna con data e affidabilità, e quale guida i calcoli. `snap`: forma di `istantanea()`.
export function blocchiRiferimento(snap) {
  const celle = [];
  const guida = !snap.riferimento?.datato && snap.riferimento?.affidabilita !== 'bassa' ? snap.riferimento?.fonte : null;
  if (snap.prova) {
    celle.push(cell({
      title: snap.prova.reps === 1 ? 'Massimale testato' : 'Prova di forza · ' + snap.prova.reps + ' ripetizioni', chevron: false,
      sub: `${formatDate(snap.prova.data)} · misurato in una prova di forza${snap.prova.datata ? ' · datato' : ''}${guida === 'prova' ? ' · guida i calcoli' : ''}`,
      value: `${snap.prova.reps} rip · ${kg(snap.prova.kg)}`,
    }));
  }
  if (snap.stima) {
    celle.push(cell({
      title: 'Massimale stimato', chevron: false,
      sub: `${snap.stima.min ? `tra ${snap.stima.min} e ${snap.stima.max} kg · ` : ''}dalle ultime ${snap.stima.sedute} ${snap.stima.sedute === 1 ? 'seduta' : 'sedute'} (${formatDate(snap.stima.data)}) · affidabilità ${livello[snap.stima.affidabilita]}${snap.stima.datata ? ' · datata' : ''}${guida === 'stima' ? ' · guida i calcoli' : ''}`,
      value: `circa ${kg(Math.round(snap.stima.e1rm))}`,
    }));
  }
  if (snap.ultimo) {
    celle.push(cell({
      title: 'Ultimo carico usato', chevron: false,
      sub: `${snap.ultimo.data ? formatDate(snap.ultimo.data) : 'seduta precedente'}${snap.ultimo.rpe ? ` · RPE medio ${String(snap.ultimo.rpe).replace('.', ',')}` : ''}`,
      value: `${snap.ultimo.reps ? `${snap.ultimo.reps} rip · ` : ''}${kg(snap.ultimo.kg)}`,
    }));
  }
  if (!celle.length) return h('p', { class: 'muted' }, 'Ancora nessun dato: né una prova di forza né sedute con carico.');
  return list(...celle);
}

export const NOTA_RIFERIMENTI = 'Il massimale testato è un dato misurato (da una prova di forza). Quello stimato è un calcolo dalle serie normali, con la riserva indicata da RPE o RIR: è una stima, mai un massimale, e il vero valore può stare ovunque tra i due numeri scritti accanto. Conta la fonte più recente e affidabile; nessun valore è definitivo e puoi sempre cambiare il carico a mano.';

// Perché l'app propone quel carico: decisione dalle sedute, calcolo dal massimale, riferimenti e fase.
export function spiegaProposta(entry, { nome } = {}) {
  const c = entry.caricoProposto;
  if (!c) return;
  openSheet((close) => {
    const corpo = [];
    if (c.decisione) {
      const titolo = TITOLI_DECISIONE[c.decisione.azione] || 'Decisione';
      corpo.push(section('Dalle tue sedute', {}, h('div', { class: 'card' }, h('div', { class: 'fw-6' }, titolo), h('p', { class: 'mt-2', style: 'line-height:1.45' }, c.decisione.motivo),
        c.decisione.dettagli?.length ? h('ul', { class: 'foot pl-4', style: 'margin:var(--sp-2) 0 0' }, c.decisione.dettagli.map((d) => h('li', null, d))) : null)));
    }
    if (c.formula) {
      corpo.push(section('Stima teorica dal massimale', {}, h('div', { class: 'card' }, h('div', { class: 'fw-6' }, kg(c.formula.kg)), h('p', { class: 'mt-2', style: 'line-height:1.45' }, c.formula.motivo),
        h('p', { class: 'foot mt-2' }, `Arrotondato al salto di ${kgFmt(c.passo)} kg.`))));
    } else if (c.formulaNota) {
      corpo.push(section('Dal massimale', {}, h('p', { class: 'muted' }, c.formulaNota)));
    }
    corpo.push(section('Massimali e carichi', { info: NOTA_RIFERIMENTI }, blocchiRiferimento(c)));
    // il criterio scritto nella scheda: in seduta sta qui (nella card dell'esercizio si vede solo la prima volta)
    if (entry.plan?.loadCriterion) corpo.push(section('Come scegliere il carico', {}, h('div', { class: 'card' }, h('p', { style: 'line-height:1.45' }, entry.plan.loadCriterion))));
    for (const n of c.riferimento?.note || []) corpo.push(notice('info', n));
    if (c.fase && !['lontano', 'senza-calendario'].includes(c.fase)) corpo.push(notice('warn', 'La fase del calendario può consigliare di non salire: è già considerata nella proposta.'));
    return h('div', null, sheetBar(nome || entry.exerciseName, { onClose: close }), ...corpo);
  }, { label: 'Perché questa proposta' });
}

// Perché cambiare le serie rimaste di oggi: che cosa ha detto la prima serie e quanto ci si può fidare.
export function spiegaCorrezione(o, nome) {
  openSheet((close) => h('div', null, sheetBar(nome, { onClose: close }),
    section('Dopo la prima serie', {}, h('div', { class: 'card' }, h('p', { style: 'line-height:1.45' }, o.motivo), h('ul', { class: 'foot pl-4', style: 'margin:var(--sp-2) 0 0' }, o.dati.map((d) => h('li', null, d))))),
    notice('info', NOTA_CORREZIONE)), { label: 'Perché questa correzione' });
}

// ---------------------------------------------------------------- scheda: volume della settimana tipo e controlli

// Settimana scorsa muscolo per muscolo: serie svolte e, se la scheda ha dei giorni, previste a confronto.
async function settimanaScorsa(repo, exMap, fmt) {
  const scorsa = addDays(weekStart(dateStr()), -7);
  const workouts = await repo.listWorkouts();
  const fatto = volumeSvolto(workouts, exMap, scorsa);
  if (!fatto.sedute) return null;
  const prevista = volumePrevistoSettimana(await repo.listProgramsFull(), exMap, scorsa, workouts);
  const conPrevisto = prevista.serie > 0;
  const righe = previsteVsSvolte(conPrevisto ? prevista : { muscoli: {} }, fatto);
  // (0.44.0) barre orizzontali: la traccia grigia è il previsto, la barra piena lo svolto (prima solo «33 su 45» in colonna)
  const barre = barreOrizzontali(righe.map((r) => ({
    nome: MUSCOLI[r.muscolo], valore: r.svolte, previsto: conPrevisto ? r.previste : undefined,
    testo: conPrevisto ? `${fmt(r.svolte)} su ${fmt(r.previste)}` : fmt(r.svolte),
  })), { describe: 'Serie svolte e previste la settimana scorsa, per muscolo' });
  const testa = h('div', { class: 'row between' }, h('div', null, h('div', { class: 'big' }, fmt(fatto.serie), conPrevisto ? h('small', null, ` su ${fmt(prevista.serie)} serie`) : h('small', null, ' serie')),
    h('p', { class: 'foot mt-1' }, `${fatto.sedute} ${fatto.sedute === 1 ? 'seduta' : 'sedute'} · riscaldamento escluso${fatto.riscaldamento ? ` (${fatto.riscaldamento} serie)` : ''}`)));
  return section('Settimana scorsa: svolte e previste', { info: ['La traccia grigia è il previsto dalla scheda per quella settimana, la barra piena lo svolto. Una seduta saltata non si recupera: si riparte dalla successiva.', NOTA_SCHEDA] }, h('div', { class: 'card' }, testa, barre),
    conPrevisto ? null : groupF('Quella settimana la scheda non prevedeva sedute (nessun giorno scelto, oppure non era la scheda attuale): si mostrano solo le serie svolte.', { visibile: true }));
}

// Le sezioni della vista «Analisi» del dettaglio scheda; `importanti` = controlli importanti non ignorati (si mostra sul segmento).
export async function sezioniScheda(ctx, prog, v, exMap) {
  const { repo } = ctx;
  const out = [];
  const vol = volumePrevisto(v, exMap);
  if (vol.serie > 0) {
    const fmt = (n) => String(Math.round(n * 10) / 10).replace('.', ',');
    const muscoli = Object.entries(vol.muscoli).sort((a, b) => b[1] - a[1]);
    const cap = Object.entries(vol.capacita).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${CATEGORIE[k] || k} ${fmt(n)}`).join(' · ');
    // (0.62) un solo conteggio: prima due sezioni di seguito («Volume» con serie dirette e indirette, «Muscoli» con le frazionarie) davano numeri diversi
    out.push(section('Volume della settimana tipo', { info: [NOTA_SCHEDA, 'Nei lavori unilaterali le serie sono per lato. Non c\'è un volume giusto per tutti: dipende da obiettivo, fase e recupero.'] },
      muscoli.length ? h('div', { class: 'card' }, mappaVolume(vol.muscoli, { nota: null, tabella: false }), h('div', { class: 'fs-foot fw-6 muted mt-3' }, 'Serie a settimana per muscolo'),
        barreOrizzontali(muscoli.map(([m, n]) => ({ nome: MUSCOLI[m], valore: n, testo: fmt(n) })), { describe: 'Serie previste in una settimana, per muscolo' })) : null,
      vol.contattiPlio ? list(cell({ title: 'Contatti pliometrici', value: String(vol.contattiPlio), sub: 'ripetizioni di salto in una settimana, tutti i lati', chevron: false })) : null,
      h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, `Per capacità: ${cap}.`)));
    const scorsaBlocco = prog.isCurrent ? await settimanaScorsa(repo, exMap, fmt) : null;
    if (scorsaBlocco) out.push(scorsaBlocco);
  }
  const workouts = await repo.listWorkouts();
  const settings = await repo.getSettings();
  const profilo = await repo.getProfile();
  const controlli = controlliProgramma({ version: v, exMap, profile: profilo, settimane: volumeSettimane(workouts, exMap, dateStr(), 6), ignorati: prog.controlliIgnorati || [], recuperoPredefinito: settings.restDefaultSec, sostenuto: volumeSostenuto(workouts, exMap, dateStr()), misure: { ritmo: (await repo.tempi()).ritmo, oggi: dateStr(), gare: gareVicine(await repo.listEvents(), dateStr()) } });
  // coincidenze con il calendario nelle prossime due settimane (solo per la scheda attuale): forza pesante e campo nello stesso giorno
  if (prog.isCurrent) {
    const pf = (await repo.listProgramsFull()).find((x) => x.id === prog.id);
    if (pf) {
      const oggi = dateStr();
      const occs = planInRange([pf], await repo.listWorkouts(), oggi, addDays(oggi, 14), oggi).items.filter((o) => ['programmata', 'in_corso'].includes(o.status));
      const ign = new Map((prog.controlliIgnorati || []).map((x) => [x.id, x]));
      controlli.push(...conflittiCalendario({ occs, events: await repo.listEvents(), exMap, versioni: new Map(pf.versions.map((x) => [x.id, x])) }).map((c) => ({
        id: c.id, livello: c.livello === 'attenzione' ? 'avviso' : 'suggerimento', area: 'calendario', testo: c.testo, perche: c.perche, affidabilita: c.livello === 'attenzione' ? 'documento di partenza (MB25)' : 'scelta applicata',
        soluzione: c.livello === 'attenzione' ? 'Sposta la seduta prima o alleggerisci le gambe in quella seduta.' : 'Separa palestra e campo di qualche ora, alleggerisci le gambe in palestra o sposta la seduta.',
        ...(ign.has(c.id) ? { ignorato: ign.get(c.id) } : {}),
      })));
    }
  }
  out.push(section('Controlli sulla scheda', {}, elencoControlli(controlli, { repo, programId: prog.id, aggiorna: () => ctx.render() }),
    groupF('Sono segnalazioni, non divieti: la scheda è tua. Puoi ignorarne una scrivendo il motivo.')));
  // andamento della scheda intera nelle ultime settimane: segnali e proposte, mai applicati da soli
  if (prog.isCurrent) {
    const pf = (await repo.listProgramsFull()).find((x) => x.id === prog.id);
    const events = await repo.listEvents();
    const fase = faseDelGiorno({ today: dateStr(), events, workouts, recovery: await repo.listRecovery() });
    const ad = adattamentoScheda({ program: pf, workouts, exMap, profile: profilo, today: dateStr(), fase, events, settings: await repo.getSettings() });
    const righe = [
      ...ad.segnali.map((x) => cell({ icon: 'info', tint: 't-info', title: x.testo, sub: `${x.perche} · ${x.affidabilita}`, chevron: false })),
      ...ad.proposte.map((x) => cell({ icon: 'lampadina', tint: 't-ultimate', title: `Proposta: ${x.testo}`, sub: `${x.perche} · ${x.affidabilita}`, ...(x.id === 'leggera' ? { onClick: () => apriSettimana(ctx, { leggera: true }) } : { chevron: false }) })),
    ];
    out.push(section('Andamento della scheda', { info: `Ultime settimane (dal ${formatDate(ad.periodo.from)}). Le proposte non si applicano da sole e non nascono da una seduta sola: se ti convincono, modifica la scheda.` }, righe.length ? list(...righe) : h('p', { class: 'foot' }, ad.datiInsufficienti ? 'Ancora pochi dati per valutare la scheda intera: servono alcune settimane di sedute.' : 'Nessun segnale che chieda di rivedere la scheda.'),
      ));
  }
  return { sezioni: out, importanti: controlli.filter((c) => c.livello === 'importante' && !c.ignorato).length, avvisi: controlli.filter((c) => c.livello === 'avviso' && !c.ignorato).length };
}

export { icon, groupH };
