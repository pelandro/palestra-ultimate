// Revisione della progressione di una scheda: per ogni esercizio che cosa dicono le sedute svolte, con il perché.
// Si applicano solo variazioni motivate (sostituire un esercizio, cambiare serie o fascia di ripetizioni): nasce una versione nuova della scheda,
// la precedente e le sedute già svolte non si toccano. Il carico da provare compare in seduta, non cambia la scheda.
import { h, icon, page, section, list, cell, empty, notice, openSheet, sheetBar, toast, info } from './kit.js';
import { describePlan } from '../core/programs.js';
import { revisioneScheda, applicaVariazioni, MOTIVI_VARIAZIONE } from '../core/progressione.js';
import { CAUSE } from '../core/stallo.js';
import { faseDelGiorno } from '../core/fase.js';
import { passoPer } from '../core/carichi.js';
import { RUOLI, RUOLI_CONTINUI } from '../core/catalogoNucleo.js';
import { dateStr } from '../core/dates.js';
import { kgFmt } from '../core/calc.js';
import { apriSettimana } from './settimana.js';
import { avvisoFase } from './comuni.js';
import { pickExercise } from './elencoEsercizi.js';

const AZIONI = {
  aumenta: ['↑ Sali', 't-gym'], mantieni: ['= Resta', 't-gray'], riduci: ['↓ Scendi', 't-danger'], rientro: ['↺ Riparti', 't-info'], varia: ['⏸ Fermo', 't-info'], chiedi: ['? Da decidere', 't-info'], dati: ['… Pochi dati', 't-gray'],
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

export async function view(ctx, { id }) {
  const { repo } = ctx;
  const prog = await repo.getProgram(id);
  if (!prog) return page({ title: 'Progressione', back: { href: '#/schede', label: 'Schede' } }, empty('info', 'Scheda non trovata', 'Forse è stata eliminata.'));
  const [exList, workouts, events, settings] = await Promise.all([repo.listExercises({ withArchived: true }), repo.listWorkouts(), repo.listEvents(), repo.getSettings()]);
  const exMap = new Map(exList.map((e) => [e.id, e]));
  const v = prog.active;
  const oggi = dateStr();
  const fase = faseDelGiorno({ today: oggi, events, workouts });
  const decisioni = revisioneScheda({ version: v, programId: prog.id, exMap, workouts, fase, oggi, interventi: prog.versions.flatMap((x) => x.changeLog || []), passo: (ex) => passoPer(ex, settings) });
  const root = page({ title: 'Progressione', sub: prog.name, back: { href: `#/schede/${prog.id}`, label: 'Scheda' } });
  root.append(avvisoFase(fase.etichetta, fase.indicazione + (fase.note.length ? ` ${fase.note.join(' ')}` : '')));
  if (!workouts.some((w) => ['completata', 'parziale'].includes(w.status))) {
    root.append(empty('progressi', 'Ancora nessuna seduta svolta', 'Dopo almeno due sedute con carichi e sforzo registrati qui compaiono le indicazioni, esercizio per esercizio.'));
    return root;
  }
  // per decisione, non per seduta: la domanda è «che cosa devo cambiare?». Prima ciò che chiede una scelta, poi «Va bene così» (chiuso).
  const trova = (d) => { const sess = v.sessions.find((x) => x.id === d.sessionId); return { sess, pe: sess?.exercises.find((x) => x.id === d.peId) }; };
  const riga = (d) => {
    const { sess, pe } = trova(d);
    return cell({ title: d.nome, sub: sess?.name, right: h('span', { class: 'tag' }, AZIONI[d.azione][0]), onClick: () => dettaglio(d, pe, sess) });
  };
  const daCambiare = ['varia', 'rientro', 'riduci', 'aumenta', 'chiedi'].flatMap((a) => decisioni.filter((d) => d.azione === a));
  const vaBene = decisioni.filter((d) => d.azione === 'mantieni');
  const senzaDati = decisioni.filter((d) => d.azione === 'dati');
  root.append(section('Da cambiare', { info: 'Si guarda solo il lavoro svolto: servono almeno 2 sedute allo stesso carico per proporre di salire, una sola se era molto facile. Gli esercizi principali, di potenza e di prevenzione restano gli stessi: si cambiano solo con un motivo concreto. I complementari possono variare di più.' },
    daCambiare.length ? list(...daCambiare.map(riga)) : h('div', { class: 'card muted' }, 'Per ora nulla da cambiare.')));
  if (vaBene.length) {
    const etichetta = `Va bene così (${vaBene.length})`;
    const box = h('div', { class: 'mt-2', hidden: true }, list(...vaBene.map(riga)));
    root.append(h('div', { class: 'sec' }, h('button', { class: 'btn sm plain pl-1', 'aria-expanded': 'false', onClick: (ev) => { box.hidden = !box.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!box.hidden)); ev.currentTarget.textContent = box.hidden ? etichetta : 'Nascondi'; } }, etichetta), box));
  }

  if (senzaDati.length) root.append(section('Dati insufficienti', {}, list(...senzaDati.map(riga))));

  async function applica(variazione, titolo, opzioniMotivo) {
    const m = await chiediMotivo({ titolo, ...opzioniMotivo });
    if (!m) return;
    const res = applicaVariazioni(v, [{ ...variazione, ...m }], exMap, new Date().toISOString());
    if (!res.ok) { toast(res.errors[0]); return; }
    const nuova = await repo.saveProgramVersion(prog.id, { sessions: res.sessions, note: 'Variazione motivata dalla revisione della progressione', origin: 'progressione', changeLog: res.changeLog });
    toast(`Versione ${nuova.number} creata: la precedente resta.${res.supersetSciolti?.length ? ' Un superset non era più possibile con il nuovo esercizio: si fa un esercizio alla volta.' : ''}`, { duration: res.supersetSciolti?.length ? 5200 : undefined });
    ctx.render();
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
      const daStallo = { suggerito: `Fermo da ${d.dettagli.length} sedute: ${d.causa ? CAUSE[d.causa].toLowerCase() : ''}`, preselezionato: 'stallo' };
      if (pr?.tipo === 'serie') azioni.push(cell({ title: pr.delta > 0 ? 'Aggiungi una serie' : 'Togli una serie', sub: `Proposta · da ${pe.sets} a ${pe.sets + pr.delta}`, onClick: async () => { close(); await applica({ tipo: 'serie', peId: pe.id, delta: pr.delta }, pr.delta > 0 ? 'Aggiungi una serie' : 'Togli una serie', daStallo); } }));
      if (pr?.tipo === 'leggera' && prog.isCurrent) azioni.push(cell({ title: 'Prepara una settimana più leggera', sub: 'Proposta · la scheda resta com\'è', onClick: () => { close(); apriSettimana(ctx, { leggera: true }); } }));
      if (pr?.tipo === 'ripetizioni') azioni.push(cell({ title: `Passa a ${pr.repsMin}–${pr.repsMax} ripetizioni`, sub: 'Proposta · stesso esercizio, altra fascia', onClick: async () => { close(); await applica({ tipo: 'ripetizioni', peId: pe.id, repsMin: pr.repsMin, repsMax: pr.repsMax }, 'Cambia fascia di ripetizioni', daStallo); } }));
      azioni.push(cell({ title: 'Sostituisci con un\'alternativa', sub: continuo && !d.stallo ? 'È un esercizio da mantenere: serve un motivo concreto' : undefined, onClick: async () => {
        close();
        const pick = await pickExercise(repo, { title: 'Sostituisci con…', prefer: d.alternative, exclude: [d.exerciseId] });
        if (!pick) return;
        exMap.set(pick.id, pick);
        await applica({ tipo: 'sostituisci', peId: pe.id, aExerciseId: pick.id }, `Sostituisci con ${pick.name}`, { suggerito: d.stallo ? d.motivo.split('. ')[0] : '', preselezionato: d.stallo ? 'stallo' : null, avviso: continuo && !d.stallo ? `«${d.nome}» è un esercizio ${RUOLI[d.ruolo].toLowerCase()}: si cambia solo per un motivo concreto.` : null });
      } }));
      if (pe.sets > 1 && !(pr?.tipo === 'serie' && pr.delta < 0)) azioni.push(cell({ title: 'Togli una serie', sub: `Da ${pe.sets} a ${pe.sets - 1}`, onClick: async () => { close(); await applica({ tipo: 'serie', peId: pe.id, delta: -1 }, 'Togli una serie', {}); } }));
      return h('div', null, sheetBar(`${d.nome} · ${sessione.name}`, { onDone: close, doneLabel: 'Chiudi' }), ...corpo, h('div', { class: 'group-h' }, 'Se vuoi cambiare la scheda'), list(...azioni));
    }, { label: d.nome });
  }
  return root;
}
