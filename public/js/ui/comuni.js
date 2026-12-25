// Componenti condivisi tra le schermate.
import { allineaSalute } from './salute.js';
import { h, icon, openSheet, tile, list, cell, sheetBar, toast, notice, info } from './kit.js';
import { CATEGORIE, PATTERN, ATTREZZI, LIVELLI, GRUPPI, AMBITI, videoSearchUrl, ruoloDi, senzaCodiciFonte } from '../core/catalog.js';
import { RUOLI, RUOLI_CONTINUI } from '../core/catalogoNucleo.js';
import { describePlan } from '../core/programs.js';
import { numeroIt } from '../core/calc.js';
import { formatDate } from '../core/dates.js';
import { finishWorkout, suggestStatus } from '../core/workout.js';
import { mappaEsercizio } from './mappaMuscoli.js';

// Un solo ordine in tutta l'app: serie × ripetizioni (o secondi) · carico. Una serie sola: «5 rip · 72,5 kg».
function parti(s, measure) {
  const kg = s.load > 0 ? `${numeroIt(Math.round(s.load * 100) / 100)} kg${s.autoBodyweight ? ' (corpo)' : ''}` : '— kg';
  const dur = `${s.durationSec ?? '—'} s`;
  if (measure === 'kg_reps') return { q: `${s.reps ?? '—'}`, unita: ' rip', carico: kg };
  if (measure === 'reps') return { q: `${s.reps ?? '—'}`, unita: ' rip', carico: '' };
  if (measure === 'time') return { q: dur, unita: '', carico: '' };
  return { q: dur, unita: '', carico: kg };
}
const componi = (p, n) => `${n > 1 ? `${n} × ` : ''}${p.q}${n > 1 && p.carico ? '' : p.unita}${p.carico ? ` · ${p.carico}` : ''}`;

export function setText(s, measure) {
  const side = s.side ? `${s.side === 'dx' ? 'Dx' : 'Sx'} · ` : '';
  return side + componi(parti(s, measure), 1);
}

// Serie di una seduta in poche parole: le uguali di seguito si raggruppano («3 × 8 · 20 kg»), al massimo `massimo` gruppi.
// Un lavoro unilaterale si legge «5 rip per lato» o «Dx 5 rip / Sx 4 rip», non come righe separate.
export function serieRaggruppate(righe, measure, { massimo = 3 } = {}) {
  const voci = [];
  for (let i = 0; i < righe.length; i++) {
    const x = righe[i];
    const y = righe[i + 1];
    if (x.side && y?.side && y.side !== x.side) {
      const dx = parti(x.side === 'dx' ? x : y, measure);
      const sx = parti(x.side === 'sx' ? x : y, measure);
      if (componi(dx, 1) === componi(sx, 1)) voci.push({ chiave: `l:${componi(dx, 1)}`, testo: (n) => `${componi(dx, n)} per lato` });
      else voci.push({ chiave: `d:${componi(dx, 1)}/${componi(sx, 1)}`, testo: (n) => `${n > 1 ? `${n} × (` : ''}Dx ${componi(dx, 1)} / Sx ${componi(sx, 1)}${n > 1 ? ')' : ''}` });
      i += 1;
    } else {
      const p = parti(x, measure);
      const lato = x.side ? `${x.side === 'dx' ? 'Dx' : 'Sx'} · ` : '';
      voci.push({ chiave: lato + componi(p, 1), testo: (n) => lato + componi(p, n) });
    }
  }
  const gruppi = [];
  for (const v of voci) {
    if (gruppi.length && gruppi[gruppi.length - 1].chiave === v.chiave) gruppi[gruppi.length - 1].n += 1; else gruppi.push({ ...v, n: 1 });
  }
  return gruppi.slice(0, massimo).map((g) => g.testo(g.n)).join('; ') + (gruppi.length > massimo ? ' …' : '');
}

export function effortText(s) {
  if (s.rpe) return `RPE ${numeroIt(s.rpe)}`;
  if (s.rir != null) return `RIR ${numeroIt(s.rir)}`;
  return '';
}

// Superset della seduta come lettere: la prima coppia A1/A2, la seconda B1/B2… (`abbinato` sta sulla seconda prescrizione).
export function etichetteSuperset(esercizi) {
  const out = [];
  let lettera = 0;
  esercizi.forEach((pe, i) => {
    if (pe.abbinato && i > 0) {
      const L = String.fromCharCode(65 + lettera++);
      out[i - 1] = { etichetta: `${L}1`, posto: 'primo' };
      out[i] = { etichetta: `${L}2`, posto: 'secondo' };
    }
  });
  return out;
}

// Icona e colore per categoria di esercizio
export const CAT_ICON = { forza: 'schede', potenza: 'fiamma', pliometria: 'salto', core: 'core', prevenzione: 'scudo', mobilita: 'regola', condizionamento: 'cronometro' };

export function tagsFor(ex, { compatto = false } = {}) {
  const ruolo = h('span', { class: 'tag', title: RUOLI_CONTINUI.includes(ruoloDi(ex)) ? 'Resta stabile nella scheda: si cambia solo con un motivo' : 'Può variare più liberamente' }, `Ruolo: ${RUOLI[ruoloDi(ex)]}`);
  const gruppo = ex.gruppo ? h('span', { class: 'tag' }, GRUPPI[ex.gruppo] || ex.gruppo) : null;
  const altri = [
    h('span', { class: 'tag' }, CATEGORIE[ex.categoria] || ex.categoria),
    h('span', { class: 'tag' }, PATTERN[ex.pattern] || ex.pattern),
    h('span', { class: 'tag' }, ex.laterality === 'unilaterale' ? 'Unilaterale' : 'Bilaterale'),
    h('span', { class: 'tag' }, LIVELLI[ex.level] || ex.level),
    ex.ambito === 'generale' ? h('span', { class: 'tag' }, AMBITI.generale) : null,
  ].filter(Boolean);
  if (!compatto) return h('div', { class: 'tags' }, gruppo, ...altri, ruolo);
  // pagina dell'esercizio: due gettoni (gruppo e ruolo), il resto dietro «Dettagli»
  const resto = h('div', { class: 'tags mt-2', hidden: true }, ...altri);
  const apri = h('button', { class: 'chip', 'aria-expanded': 'false', onClick: () => { resto.hidden = !resto.hidden; apri.setAttribute('aria-expanded', String(!resto.hidden)); apri.textContent = resto.hidden ? 'Dettagli' : 'Meno'; } }, 'Dettagli');
  return h('div', null, h('div', { class: 'tags' }, gruppo, ruolo, apri), resto);
}

// (0.42.0) Pagina dell'esercizio: gruppo, ruolo e attrezzatura in una riga di testo (prima erano gettoni che sembravano
// pulsanti); il resto delle caratteristiche dietro «ⓘ».
export function rigaEsercizio(ex) {
  const testo = [GRUPPI[ex.gruppo] || CATEGORIE[ex.categoria], RUOLI[ruoloDi(ex)], equipmentText(ex) || null].filter(Boolean).join(' · ');
  const dettagli = [
    `Tipo: ${CATEGORIE[ex.categoria] || ex.categoria}`,
    `Movimento: ${PATTERN[ex.pattern] || ex.pattern}`,
    ex.laterality === 'unilaterale' ? 'Unilaterale (un lato per volta)' : 'Bilaterale',
    `Livello: ${LIVELLI[ex.level] || ex.level}`,
    ex.ambito === 'generale' ? `Ambito: ${AMBITI.generale}` : null,
    `Ruolo: ${RUOLI[ruoloDi(ex)]}. ${RUOLI_CONTINUI.includes(ruoloDi(ex)) ? 'Resta stabile nella scheda: si cambia solo con un motivo.' : 'Può variare più liberamente.'}`,
  ].filter(Boolean);
  return h('p', { class: 'riga-esercizio foot' }, h('span', null, testo), info('Caratteristiche', ...dettagli));
}

// «Dose di partenza»: serie, ripetizioni o durata, sforzo e recupero di partenza, con la nota su dove metterlo (orientativo).
export function proposalBlock(ex, { nota = true } = {}) {
  if (!ex.proposta) return null;
  const p = ex.proposta;
  return h('div', { class: 'card' },
    h('div', { class: 'fw-6' }, describePlan({ sets: p.sets, repsMin: p.repsMin, repsMax: p.repsMax, durationMin: p.durationMin, durationMax: p.durationMax, rpe: p.rpe, restSec: p.restSec, perLato: ex.laterality === 'unilaterale' }, ex.measure)),
    p.nota ? h('p', { class: 'mt-2', style: 'line-height:1.45' }, senzaCodiciFonte(p.nota)) : null,
    // una riga sola: la provenienza (fascia del documento o scelta dell'app) e che i valori vanno adattati
    !nota ? null : h('p', { class: 'foot mt-2' }, p.fonte === 'documento'
      ? 'Valori di partenza dalla fascia del documento di partenza: adattali a livello, obiettivo e fase.'
      : 'Valori di partenza scelti dall\'app: adattali a livello, obiettivo e fase.'));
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

// Muscoli nel pannello dell'esercizio: mappa (se c'è) e testo del catalogo.
function muscoliBlocco(ex) {
  const mappa = mappaEsercizio(ex);
  if (!mappa) return ex.muscoli ? line('Muscoli coinvolti', ex.muscoli) : null;
  // nel pannello (spesso aperto in seduta) basta la mappa con i nomi: il testo lungo resta nella pagina completa
  return h('div', null, h('div', { class: 'group-h ml-0' }, 'Muscoli'), mappa);
}

export function exerciseInfoBody(ex) {
  return h('div', null,
    tagsFor(ex),
    ex.equipment?.length ? h('p', { class: 'foot mt-3' }, `Attrezzatura: ${equipmentText(ex)}`) : null,
    line('Come si esegue', ex.instructions),
    line('Errori comuni', ex.errors),
    line('Quando fermarsi', ex.stop),
    muscoliBlocco(ex),
    ex.proposta ? h('div', null, h('div', { class: 'group-h ml-0' }, 'Dose di partenza'), proposalBlock(ex)) : null,
    ex.caution ? h('div', { class: 'notice warn mt-4' }, icon('attenzione'), h('div', null, senzaCodiciFonte(ex.caution))) : null,
    ex.userNote ? line('La tua nota', ex.userNote) : null,
    h('div', { class: 'group-h ml-0' }, 'Video'),
    videoBlock(ex));
}

export function showExercise(ex) {
  openSheet((close) => h('div', null,
    sheetBar(ex.name, { onClose: close }),
    exerciseInfoBody(ex),
    h('div', { class: 'grid2 mt-4' },
      h('a', { class: 'btn block gray', href: `#/esercizi/${ex.id}`, onClick: () => close() }, 'Pagina completa'),
      h('a', { class: 'btn block gray', href: `#/progressi/esercizio/${ex.id}`, onClick: () => close() }, 'I tuoi dati'))), { label: ex.name });
}

const NOME_ESITO = { completata: 'completata', parziale: 'parziale', saltata: 'non svolta' };

// Evita di aprire una seconda seduta mentre ce n'è già una in corso: propone di riprendere quella.
export async function conControlloSeduta(ctx, avvia) {
  const running = await ctx.repo.inProgress();
  if (!running) return avvia();
  const esito = suggestStatus(running);
  return openSheet((close, cancel) => h('div', null, sheetBar('Hai già una seduta in corso', { onCancel: cancel }),
    h('p', { class: 'muted mb-4' }, `«${running.name}» del ${formatDate(running.date)} non è ancora chiusa.`),
    h('div', { class: 'stack' },
      h('button', { class: 'btn primary block', onClick: () => { close(); ctx.go(`#/seduta/${running.id}`); } }, 'Riprendi quella'),
      h('button', { class: 'btn gray block', onClick: async () => {
        // chiude la vecchia con l'esito che le sue serie suggeriscono (come «Chiudi» in seduta), poi ne inizia una nuova
        try { await ctx.repo.saveWorkout(finishWorkout(running, esito, new Date().toISOString())); } catch { toast('Non riesco a chiudere quella seduta: riprova'); return; }
        allineaSalute(ctx.repo, running.id).catch(() => {});
        close(); toast(`«${running.name}» chiusa come ${NOME_ESITO[esito]}`); avvia();
      } }, `Chiudi quella (${NOME_ESITO[esito]}) e inizia`),
      h('button', { class: 'btn plain block', onClick: () => { close(); avvia(); } }, 'Tienile aperte tutte e due'),
      h('button', { class: 'btn plain block', onClick: () => close() }, 'Annulla'))), { label: 'Hai già una seduta in corso' });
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
