// Revisione della progressione di una scheda: per ogni esercizio che cosa dicono le sedute svolte, con il perché.
// Si applicano solo variazioni motivate (sostituire un esercizio, cambiare serie o fascia di ripetizioni): nasce una versione nuova della scheda,
// la precedente e le sedute già svolte non si toccano. Il carico da provare compare in seduta, non cambia la scheda.
import { risposteDomanda, segnoTieni, DOMANDE } from '../core/restaIndietro.js';
import { h, icon, page, section, list, cell, empty, notice, openSheet, sheetBar, toast, chooseAction, askConfirm, apribile, elencoConResto } from './kit.js';
import { ricorda } from './memoria.js';
import { ESITI, chiaviAccettate, nonProporre } from '../core/memoria.js';
import { undoToast } from './comuni.js';
import { scegliSostituto } from './sostituisci.js';
import { MOTIVI_SOSTITUZIONE } from '../core/sostituzione.js';
import { controlliProgramma } from '../core/qualitaProgramma.js';
import { p } from '../core/parametri.js';
import { describePlan } from '../core/programs.js';
import { applicaVariazioni, testoVariazione, MOTIVI_VARIAZIONE } from '../core/progressione.js';
import { CAUSE, motivoProposta, AVVISO_DIFFUSO } from '../core/stallo.js';
import { contestoScheda } from '../core/contestoDecisione.js';
import { RUOLI, RUOLI_CONTINUI } from '../core/catalogoNucleo.js';
import { dateStr, formatDate, formatShort } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { apriSettimana } from './settimana.js';
import { tenutaScheda, spintaPerStallo, DOVE } from '../core/tenuteProposte.js';
import { avvisoFase } from './comuni.js';

const AZIONI = {
  aumenta: ['↑ Sali', 't-gym'], mantieni: ['= Resta', 't-gray'], riduci: ['↓ Scendi', 't-danger'], rientro: ['↺ Riparti', 't-info'], varia: ['⏸ Fermo', 't-info'], cala: ['↘ In calo', 't-danger'], chiedi: ['? Da decidere', 't-info'], dati: ['… Pochi dati', 't-gray'],
};

// Chiede il motivo di una variazione: obbligatorio, scelto tra quelli concreti e scritto in poche parole.
function chiediMotivo({ titolo, suggerito = '', preselezionato = null, avviso = null }) {
  return new Promise((resolve) => {
    let id = preselezionato;
    let fatto = false;
    openSheet((close, cancel) => {
      const testo = h('textarea', { 'aria-label': 'Motivo in poche parole', placeholder: 'Per esempio: quattro sedute ferme a 100 kg', style: 'min-height:80px' }, suggerito);
      const opzioni = h('div', { class: 'list' });
      const disegna = () => opzioni.replaceChildren(...MOTIVI_VARIAZIONE.map((m) => h('button', { class: 'cell', 'aria-pressed': String(id === m.id), onClick: () => { id = m.id; disegna(); } },
        h('div', { class: 'grow' }, h('div', { class: 't' }, m.label)), id === m.id ? icon('spunta', 'chev') : null)));
      disegna();
      const salva = () => {
        const motivo = testo.value.trim();
        if (!id) { toast('Scegli il motivo.'); return; }
        if (motivo.length < 5) { toast('Scrivi in poche parole il motivo.'); return; }
        fatto = true; close(); resolve({ motivoId: id, motivo });
      };
      return h('div', null, sheetBar(titolo, { onCancel: cancel, onDone: salva, doneLabel: 'Applica' }),
        avviso ? notice('warn', avviso) : null,
        h('div', { class: 'group-h' }, 'Perché?'), opzioni,
        h('div', { class: 'group-h' }, 'Motivo (obbligatorio)'), testo,
        h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Nasce una versione nuova della scheda con questo motivo registrato. La versione attuale e le sedute già svolte non cambiano.'));
    }, { label: titolo, onClose: () => { if (!fatto) resolve(null); }, guard: false });
  });
}

export async function view(ctx, { id, query }) {
  const { repo } = ctx;
  const prog = await repo.getProgram(id);
  if (!prog) return page({ title: 'Progressione', back: { href: '#/schede', label: 'Schede' } }, empty('info', 'Scheda non trovata', 'Forse è stata eliminata.'));
  const [exList, workouts, events, settings, profilo, tempi] = await Promise.all([repo.listExercises({ withArchived: true }), repo.listWorkouts(), repo.listEvents(), repo.getSettings(), repo.getProfile(), repo.tempi()]);
  const exMap = new Map(exList.map((e) => [e.id, e]));
  const v = prog.active;
  const oggi = dateStr();
  const { decisioni, fase, interventi, esiti, faticaDiffusa } = contestoScheda({ program: prog, version: v, exMap, workouts, events, settings, oggi });
  const root = page({ title: 'Progressione', sub: prog.name, back: { href: `#/schede/${prog.id}`, label: 'Scheda' } });
  root.append(avvisoFase(fase.etichetta, fase.indicazione + (fase.note.length ? ` ${fase.note.join(' ')}` : '')));
  if (!workouts.some((w) => ['completata', 'parziale'].includes(w.status))) {
    root.append(empty('progressi', 'Ancora nessuna seduta svolta', 'Dopo almeno due sedute con carichi e sforzo registrati qui compaiono le indicazioni, esercizio per esercizio.'));
    return root;
  }
  if (faticaDiffusa) root.append(notice('warn', AVVISO_DIFFUSO));
  // per decisione, non per seduta: la domanda è «che cosa devo cambiare?». Prima ciò che chiede una scelta, poi «Va bene così» (chiuso).
  const trova = (d) => { const sess = v.sessions.find((x) => x.id === d.sessionId); return { sess, pe: sess?.exercises.find((x) => x.id === d.peId) }; };
  const riga = (d, etichetta = true) => {
    const { sess, pe } = trova(d);
    return cell({ title: d.nome, sub: [sess?.name, etichetta ? null : describePlan({ ...pe, abbinato: false }, exMap.get(d.exerciseId)?.measure)].filter(Boolean).join(' · '), right: etichetta ? h('span', { class: 'tag' }, AZIONI[d.azione][0]) : null, onClick: () => dettaglio(d, pe, sess) });
  };
  const daCambiare = ['cala', 'varia', 'rientro', 'riduci', 'aumenta', 'chiedi'].flatMap((a) => decisioni.filter((d) => d.azione === a));
  const vaBene = decisioni.filter((d) => d.azione === 'mantieni');
  const senzaDati = decisioni.filter((d) => d.azione === 'dati');
  // la tenuta adatta alla situazione, al massimo una (core/tenuteProposte.js): si applica solo con un tocco e un motivo
  const tenuta = tenutaScheda({ version: v, programId: prog.id, exMap, profile: profilo, workouts, interventi, novita: fase.consentiAumenti !== false, ritmo: tempi.ritmo, rifiutati: nonProporre(settings) });
  if (tenuta) {
    root.append(section('Una tenuta da aggiungere', {}, list(cell({ title: tenuta.titolo, sub: tenuta.testo, onClick: () => applica(tenuta.variazione, tenuta.titolo, { suggerito: tenuta.sostegno, preselezionato: 'nuova-capacita' }) })),
      h('p', { class: 'foot mt-2' }, tenuta.sostegno)));
  }
  root.append(section('Da cambiare', { info: 'Si guarda solo il lavoro svolto: servono almeno 2 sedute allo stesso carico per proporre di salire, una sola se era molto facile. Gli esercizi principali, di potenza e di prevenzione restano gli stessi: si cambiano solo con un motivo concreto. I complementari possono variare di più.' },
    daCambiare.length ? list(...daCambiare.map((d) => riga(d))) : h('div', { class: 'card muted' }, 'Per ora nulla da cambiare.')));
  if (vaBene.length) {
    root.append(h('div', { class: 'sec' }, apribile('Va bene così', list(...vaBene.map((d) => riga(d, false))), { valore: String(vaBene.length) })));
  }

  // com'è andata dopo le modifiche già fatte (core/memoria.js): una descrizione, mai il merito o la colpa
  if (esiti.length) {
    root.append(section('Dopo i cambi', { info: ESITI.spiega }, elencoConResto(esiti.map((e) => cell({ title: testoVariazione(e.c, exMap), sub: e.kind === 'presto' ? `${formatDate(e.data)} · se ne parla dal ${formatShort(e.riguarda)}` : `${formatDate(e.data)} · ${e.testo}`,
      right: h('span', { class: 'tag' }, ESITI[e.kind]), onClick: e.indietro ? () => applica(e.indietro, 'Rimetti com\'era', { suggerito: 'Dopo la modifica è sceso', preselezionato: 'stallo' }) : null, label: e.indietro ? `${testoVariazione(e.c, exMap)}: ${e.testo} Tocca per rimettere com'era` : null })), 'Tutti i cambi')));
  }

  if (senzaDati.length) root.append(section('Dati insufficienti', {}, list(...senzaDati.map((d) => riga(d, false)))));

  // `nonPiace`: l'esercizio che l'utente ha detto di non gradire
  async function applica(variazione, titolo, { nonPiace = null, ...opzioniMotivo } = {}) {
    const m = await chiediMotivo({ titolo, ...opzioniMotivo });
    if (!m) return;
    const res = applicaVariazioni(v, [{ ...variazione, ...m }], exMap, new Date().toISOString());
    if (!res.ok) { toast(res.errors[0]); return; }
    // la settimana si ricontrolla dopo il cambio: si dice solo ciò che prima non c'era
    const controlla = (sessions) => controlliProgramma({ version: { ...v, sessions }, exMap, profile: profilo, ignorati: prog.controlliIgnorati || [], recuperoPredefinito: settings.restDefaultSec, misure: { ritmo: tempi.ritmo } }).filter((c) => c.livello !== 'suggerimento');
    const primaIds = new Set(controlla(v.sessions).map((c) => c.id));
    const nuovo = controlla(res.sessions).find((c) => !primaIds.has(c.id));
    if (nuovo && !(await askConfirm({ title: 'Applicare comunque?', text: `Dopo il cambio: ${nuovo.testo}`, ok: 'Applica' }))) return;
    const nuova = await repo.saveProgramVersion(prog.id, { sessions: res.sessions, note: 'Variazione motivata dalla revisione della progressione', origin: 'progressione', changeLog: res.changeLog });
    const { annulla } = await ricorda(ctx, { accettate: chiaviAccettate([variazione], (peId) => v.sessions.flatMap((s) => s.exercises).find((x) => x.id === peId)?.exerciseId), nonPiace: nonPiace ? `nuovo:${nonPiace}` : null });
    undoToast(`Versione ${nuova.number} creata.${res.supersetSciolti?.length ? ' Un superset non era più possibile con il nuovo esercizio: si fa un esercizio alla volta.' : ''}`, async () => { if (await repo.annullaVersione(prog.id, nuova.id, v.id)) await annulla(); ctx.render(); });
    ctx.render();
  }

  // da «Rispondi» in Oggi si arriva già sull'esercizio; una volta aperto, l'indirizzo torna quello della pagina
  const chiesto = decisioni.find((d) => d.domanda && d.peId === query?.get('p'));
  if (query?.get('p')) history.replaceState(history.state, '', `#/schede/${prog.id}/progressione`);
  if (chiesto) { const { sess, pe } = trova(chiesto); if (pe) setTimeout(() => { if (root.isConnected) dettaglio(chiesto, pe, sess); }, 0); }

  async function tieni(pe) {
    const prima = (await repo.getSettings()).dismissedHints || [];
    await repo.dismissHint(segnoTieni(pe.id));
    toast('Resta com\'è', { action: { label: 'Annulla', fn: async () => { await repo.saveSettings({ dismissedHints: prima }); ctx.render(); } } });
    ctx.render();
  }

  // le modifiche meno comuni stanno dietro un tocco: ognuna chiede il motivo e resta nel registro
  async function altreModifiche(d, pe, sessione) {
    const i = sessione.exercises.findIndex((x) => x.id === pe.id);
    const altre = v.sessions.filter((s) => s.id !== sessione.id);
    const passoRecupero = p('variazione.passoRecuperoSec');
    const perche = { preselezionato: 'esigenze' };
    const scelte = [
      pe.repsMin != null && exMap.get(pe.exerciseId)?.categoria === 'forza' ? { label: 'Cambia fascia di ripetizioni', value: 'fascia', icon: 'regola' } : null,
      { label: 'Più recupero', value: 'piu', icon: 'cronometro' },
      pe.restSec > passoRecupero ? { label: 'Meno recupero', value: 'meno', icon: 'cronometro' } : null,
      i > 0 ? { label: 'Fallo prima nella seduta', value: 'prima', icon: 'su' } : null,
      i < sessione.exercises.length - 1 ? { label: 'Fallo dopo nella seduta', value: 'dopo', icon: 'giu' } : null,
      altre.length ? { label: 'Spostalo in un\'altra seduta', value: 'sposta', icon: 'sposta' } : null,
    ].filter(Boolean);
    const cosa = await chooseAction(d.nome, scelte);
    if (cosa === 'fascia') {
      const fasce = ['forza', 'moderata', 'ipertrofia'].map((k) => [p(`scopo.${k}RepsMin`), p(`scopo.${k}RepsMax`)]).filter(([a, b]) => a !== pe.repsMin || b !== pe.repsMax);
      const f = await chooseAction('Quale fascia?', fasce.map(([a, b]) => ({ label: `${a}–${b} ripetizioni`, value: `${a}-${b}` })), 'Il carico proposto si adegua da solo alla fascia nuova.');
      if (f) { const [a, b] = f.split('-').map(Number); await applica({ tipo: 'ripetizioni', peId: pe.id, repsMin: a, repsMax: b }, 'Cambia fascia di ripetizioni', perche); }
    }
    if (cosa === 'piu' || cosa === 'meno') await applica({ tipo: 'recupero', peId: pe.id, restSec: (pe.restSec ?? settings.restDefaultSec) + (cosa === 'piu' ? passoRecupero : -passoRecupero) }, cosa === 'piu' ? `Più recupero (+${passoRecupero} s)` : `Meno recupero (−${passoRecupero} s)`, perche);
    if (cosa === 'prima' || cosa === 'dopo') await applica({ tipo: 'ordine', peId: pe.id, delta: cosa === 'prima' ? -1 : 1 }, 'Cambia posto nella seduta', perche);
    if (cosa === 'sposta') {
      const verso = altre.length === 1 ? altre[0].id : await chooseAction('In quale seduta?', altre.map((s) => ({ label: s.name, value: s.id })));
      if (verso) await applica({ tipo: 'sposta', peId: pe.id, aSessionId: verso }, `Sposta in ${altre.find((s) => s.id === verso).name}`, perche);
    }
  }

  function dettaglio(d, pe, sessione) {
    openSheet((close) => {
      const [etichetta] = AZIONI[d.azione];
      const corpo = [h('div', { class: 'card' }, h('div', { class: 'fw-6' }, etichetta.replace(/^\S+ /, '')),
        h('p', { class: 'foot mt-1' }, `${describePlan(pe, exMap.get(d.exerciseId)?.measure)} · ${RUOLI[d.ruolo]}${RUOLI_CONTINUI.includes(d.ruolo) ? ' (stabile)' : ''}`),
        h('p', { class: 'mt-2', style: 'line-height:1.45' }, d.motivo),
        d.causa ? h('p', { class: 'foot mt-2' }, `Causa più probabile: ${CAUSE[d.causa].toLowerCase()} · sicurezza ${d.sicurezza}. È un ragionamento sui dati registrati, non una certezza.`) : null,
        d.dettagli.length ? h('ul', { class: 'foot pl-4', style: 'margin:var(--sp-2) 0 0' }, d.dettagli.map((x) => h('li', null, x))) : null)];
      if (d.carico) corpo.push(h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, `In seduta troverai la proposta ${kgFmt(d.carico.a)} kg da applicare con un tocco: la scheda non cambia.`));
      const azioni = [];
      const continuo = RUOLI_CONTINUI.includes(d.ruolo);
      // la proposta dell'app contro lo stallo, se è una modifica della scheda: una sola, per prima, con il motivo già scritto
      const pr = d.proposta;
      const daStallo = { suggerito: motivoProposta(d), preselezionato: 'stallo' };
      if (pr?.tipo === 'serie') azioni.push(cell({ title: pr.delta > 0 ? 'Aggiungi una serie' : 'Togli una serie', sub: `Proposta · da ${pe.sets} a ${pe.sets + pr.delta}`, onClick: async () => { close(); await applica({ tipo: 'serie', peId: pe.id, delta: pr.delta }, pr.delta > 0 ? 'Aggiungi una serie' : 'Togli una serie', daStallo); } }));
      if (pr?.tipo === 'indietro') azioni.push(cell({ title: 'Rimetti com\'era', sub: `Proposta · ${pr.testo.replace(/^Rimetti com'era: |\.$/g, '')}`, onClick: async () => { close(); await applica(pr.variazione, 'Rimetti com\'era', daStallo); } }));
      if (pr?.tipo === 'leggera' && prog.isCurrent) azioni.push(cell({ title: 'Prepara una settimana più leggera', sub: 'Proposta · la scheda resta com\'è', onClick: () => { close(); apriSettimana(ctx, { leggera: true }); } }));
      if (pr?.tipo === 'ripetizioni') azioni.push(cell({ title: `Passa a ${pr.repsMin === pr.repsMax ? pr.repsMax : `${pr.repsMin}–${pr.repsMax}`} ripetizioni`, sub: d.contatti ? 'Proposta · qualche salto in più' : 'Proposta · stesso esercizio, altra fascia', onClick: async () => { close(); await applica({ tipo: 'ripetizioni', peId: pe.id, repsMin: pr.repsMin, repsMax: pr.repsMax }, d.contatti ? 'Più salti' : 'Cambia fascia di ripetizioni', d.contatti ? { suggerito: 'Qualità mantenuta: qualche salto in più', preselezionato: 'nuova-capacita' } : daStallo); } }));
      // fermo sempre nello stesso punto: la spinta contro i fermi a quell'altezza, che sceglie l'utente
      const spinta = d.stallo ? spintaPerStallo({ ex: exMap.get(d.exerciseId), version: v, exMap, profile: profilo }) : null;
      if (spinta) azioni.push(cell({ title: 'Ti blocchi sempre nello stesso punto?', sub: `Aggiungi ${spinta.name.toLowerCase()} a quell'altezza · l'esercizio resta`, onClick: async () => {
        close();
        const posizione = await chooseAction('Dove ti blocchi?', DOVE.map(([value, label]) => ({ label, value })), 'La forza cresce soprattutto vicino all\'altezza che alleni: quanto passi al sollevamento intero è incerto.');
        if (posizione) await applica({ tipo: 'aggiungi', aSessionId: sessione.id, aExerciseId: spinta.id, dopoPeId: pe.id, posizione }, spinta.name, { suggerito: `Mi blocco ${posizione.toLowerCase()}`, preselezionato: 'stallo' });
      } }));
      // saltato, sostituito o mai finito: le risposte pronte (core/restaIndietro.js)
      if (d.domanda) {
        for (const r of risposteDomanda(d, { pe, sessione, exMap })) azioni.push(cell({ title: r.titolo, sub: r.sub, onClick: async () => { close(); await applica(r.variazione, r.titolo, r.motivo); } }));
        azioni.push(cell({ title: 'Tienilo così', sub: 'Resta com\'è: per qualche mese non te lo chiedo più', onClick: async () => { close(); await tieni(pe); } }));
      }
      azioni.push(cell({ title: 'Sostituisci con un\'alternativa', sub: continuo && !d.stallo ? 'È un esercizio da mantenere: serve un motivo concreto' : undefined, onClick: async () => {
        close();
        const scelta = await scegliSostituto(repo, { ex: exMap.get(d.exerciseId), esercizi: exList, profilo, preferiti: settings.preferiti || [], nonProposti: nonProporre(settings), prefer: d.alternative, presenti: sessione.exercises.map((x) => x.exerciseId), motivo: d.stallo ? 'fermo' : 'non-piace', conOccupato: false });
        if (!scelta) return;
        const pick = scelta.ex;
        const m = MOTIVI_SOSTITUZIONE.find((x) => x.id === scelta.motivo);
        exMap.set(pick.id, pick);
        await applica({ tipo: 'sostituisci', peId: pe.id, aExerciseId: pick.id }, `Sostituisci con ${pick.name}`, { suggerito: d.stallo && m.id === 'fermo' ? d.motivo.split('. ')[0] : m.label, preselezionato: m.motivoId, nonPiace: scelta.motivo === 'non-piace' ? d.exerciseId : null, avviso: continuo && !d.stallo ? `«${d.nome}» è un esercizio ${RUOLI[d.ruolo].toLowerCase()}: si cambia solo per un motivo concreto.` : null });
      } }));
      if (pe.sets > 1 && !(pr?.tipo === 'serie' && pr.delta < 0) && d.domanda?.tipo !== 'non-finito') azioni.push(cell({ title: 'Togli una serie', sub: `Da ${pe.sets} a ${pe.sets - 1}`, onClick: async () => { close(); await applica({ tipo: 'serie', peId: pe.id, delta: -1 }, 'Togli una serie', {}); } }));
      azioni.push(cell({ title: 'Altre modifiche', sub: 'Ripetizioni, recupero, posto, seduta', onClick: () => { close(); altreModifiche(d, pe, sessione); } }));
      return h('div', null, sheetBar(`${d.nome} · ${sessione.name}`, { onClose: close }), ...corpo, h('div', { class: 'group-h' }, d.domanda ? DOMANDE[d.domanda.tipo] : 'Se vuoi cambiare la scheda'), list(...azioni));
    }, { label: d.nome });
  }
  return root;
}
