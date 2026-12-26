// Schede: elenco, dettaglio, modifica (con giorni della settimana) e importazione.
import { testoVariazione } from '../core/progressione.js';
import { scopiPer, applicaScopo, ritmoDi, durataRitmo } from '../core/isometrie.js';
import { rigaBlocco } from './blocco.js';
import { apriNuovoBlocco } from './nuovoBlocco.js';
import { apriMigliora } from './migliora.js';
import { h, icon, empty, page, section, list, cell, navButton, segLinks, segmented, toast, openSheet, sheetBar, askConfirm, chooseAction, groupF, groupH, info, apribile, elencoApribile, riga, rigaInterruttore, rigaNumero, tempoBreve, leggiTempo } from './kit.js';
import { maniglia } from './riordina.js';
import { replace } from './dom.js';
import { emptySession, describePlan, erroreCampiPrescrizione, validateProgramDraft, nextSessionIndex, duplicaSeduta, nomeCopia } from '../core/programs.js';
import { nextPlanned } from '../core/pianificazione.js';
import { loadData, planFor, openOccurrence, avviaSedutaScheda } from './azioni.js';
import { durataSeduta, NOTA_DURATA } from '../core/durata.js';
import { showExercise, undoToast, etichetteSuperset } from './comuni.js';
import { miniatura } from './mappaMuscoli.js';
import { resocontoPrimaDelCambio } from './resoconto.js';
import { pickExercise } from './elencoEsercizi.js';
import { preferitiPerSostituzione } from '../core/alternative.js';
import { prescrizioneConsigliata } from '../core/prescrizione.js';
import { formatDate, dateStr, addDays, capitalize, isoWeekday, GIORNI_BREVI, GIORNI_NOMI } from '../core/dates.js';
import { sezioniScheda } from './programmazione.js';
import { controlliProgramma } from '../core/qualitaProgramma.js';
import { volumeSostenuto } from '../core/sostenuto.js';
import { gareVicine } from '../core/fase.js';
import { elencoControlli } from './controlli.js';
import { ruoloDi } from '../core/catalog.js';
import { compatibili, normalizza, dopoSpostamento } from '../core/superset.js';
import { ammetteLeggere, ammetteLibera, erroreSerieDiverse } from '../core/serieDiverse.js';
import { p as par } from '../core/parametri.js';
import { flip } from './movimento.js';
import { RUOLI, RUOLI_CONTINUI } from '../core/catalogoNucleo.js';

export const schedeTabs = (active) => segLinks([['#/schede', 'Schede', active === 'schede'], ['#/esercizi', 'Esercizi', active === 'esercizi']]);
const giorniTesto = (wd) => (wd?.length ? [...wd].sort().map((d) => GIORNI_NOMI[d - 1].slice(0, 3)).join(', ') : '');

// «Nuova scheda…»: un solo menu con i quattro modi (la porta è la stessa dalla riga e dal «+» in alto)
async function menuNuovaScheda(ctx, daRivedere = 0) {
  const v = await chooseAction('Nuova scheda', [
    { label: 'Crea con la guida (senza AI)', value: 'guidata', icon: 'regola' },
    { label: daRivedere ? `Chiedi a Claude · ${daRivedere} ${daRivedere === 1 ? 'proposta da rivedere' : 'proposte da rivedere'}` : 'Chiedi a Claude', value: 'claude', icon: 'lampadina' },
    { label: 'Scrivila a mano', value: 'nuova', icon: 'matita' },
    { label: 'Importa dal testo', value: 'importa', icon: 'carica' },
  ]);
  if (v) ctx.go(`#/schede/${v}`);
}

// La prossima seduta di una scheda: quella in calendario, oppure quella dopo l'ultima svolta. La stessa in elenco e nel dettaglio.
async function prossimaSeduta(repo, prog, v) {
  const oggi = dateStr();
  const data = await loadData(repo);
  const occ = nextPlanned(planFor(data, oggi, addDays(oggi, 14), oggi).items.filter((o) => o.programId === prog.id), oggi);
  return { occ, id: occ ? occ.sessionId : v.sessions[nextSessionIndex(v, data.workouts, prog.id)]?.id,
    quando: !occ ? 'Prossima' : occ.date === oggi ? 'Oggi' : capitalize(GIORNI_NOMI[isoWeekday(occ.date) - 1]) };
}
// Riga di una seduta: nome, quando, quanto dura; a destra «Inizia» (pieno solo sulla prossima).
function testiSeduta(s, { prossima, exMap, tempi }) {
  const d = s.exercises.length ? durataSeduta(s, exMap, tempi) : null;
  const n = s.exercises.length;
  return { durata: d, testo: [prossima?.id === s.id ? prossima.quando : null, s.weekdays?.length && !(prossima?.id === s.id && prossima.occ && s.weekdays.length === 1) ? giorniTesto(s.weekdays) : null, `${n} ${n === 1 ? 'esercizio' : 'esercizi'}`, d ? `≈\u00a0${d.minuti}\u00a0min` : null].filter(Boolean).join(' · ') };
}
const iniziaBtn = (ctx, prog, v, s, prossima) => (!s.exercises.length ? null
  : h('button', { class: prossima?.id === s.id ? 'btn primary sm' : 'btn sm plain inizia-seduta', 'aria-label': `Inizia ${s.name}`,
    onClick: () => (prossima?.id === s.id && prossima.occ ? openOccurrence(ctx, prossima.occ) : avviaSedutaScheda(ctx, prog.id, v.id, s.id)) }, icon('play'), 'Inizia'));

export async function list_(ctx) {
  const { repo } = ctx;
  const all = await repo.listProgramsFull();
  const programs = all.filter((p) => !p.archived);
  const archived = all.filter((p) => p.archived && !p.eliminata);
  const daRivedere = (await repo.listProposals()).filter((x) => x.status === 'in_revisione').length;
  const root = page({ title: 'Schede', actions: [navButton('piu', { onClick: () => menuNuovaScheda(ctx, daRivedere), label: 'Nuova scheda' })] }, schedeTabs('schede'));
  if (daRivedere) root.append(h('a', { class: 'notice info', href: '#/schede/claude' }, icon('lampadina'), h('div', { class: 'grow' }, `${daRivedere} ${daRivedere === 1 ? 'proposta di Claude da rivedere' : 'proposte di Claude da rivedere'} `, h('b', { style: 'color:var(--accent-text)' }, 'Rivedi'))));
  if (!programs.length) {
    // stato vuoto (0.42.0): i quattro modi in un elenco solo, senza un riquadro sotto che ripeteva «Scrivila a mano»
    root.append(section('Crea la tua prima scheda', {}, list(
      cell({ icon: 'regola', tint: 't-gym', tileLg: true, title: 'Crea con la guida', bold: true, sub: 'Cinque passi, una bozza da modificare: senza AI', href: '#/schede/guidata' }),
      cell({ icon: 'lampadina', tint: 't-ultimate', tileLg: true, title: 'Chiedi una scheda a Claude', bold: true, sub: 'Una proposta basata sui tuoi dati, che approvi tu', href: '#/schede/claude' }),
      cell({ icon: 'matita', tint: 't-gray', tileLg: true, title: 'Scrivila a mano', bold: true, sub: 'Sedute ed esercizi scelti da te', href: '#/schede/nuova' }),
      cell({ icon: 'carica', tint: 't-gray', tileLg: true, title: 'Importa una scheda', bold: true, sub: 'Incolla il testo di una scheda', href: '#/schede/importa' })),
      groupF('Puoi anche allenarti senza scheda, con una seduta libera da Oggi.')));
  } else {
    const cur = programs.find((p) => p.isCurrent);
    const versioneDi = (p) => p.versions.find((x) => x.id === p.activeVersionId) || p.versions[p.versions.length - 1];
    const rigaScheda = (p) => {
      const v = versioneDi(p);
      const days = [...new Set(v.sessions.flatMap((x) => x.weekdays || []))];
      return cell({ icon: 'schede', tint: 't-gym', tileLg: true, title: p.name, bold: true,
        sub: [`${v.sessions.length} ${v.sessions.length === 1 ? 'seduta' : 'sedute'}`, p.conclusa ? `conclusa il ${formatDate(p.conclusa)}` : days.length ? giorniTesto(days) : 'giorni non scelti'].join(' · '), href: `#/schede/${p.id}` });
    };
    if (cur) {
      // la scheda attuale in grande, con la prossima seduta e un tocco per iniziarla
      const v = versioneDi(cur);
      const days = [...new Set(v.sessions.flatMap((x) => x.weekdays || []))];
      const prossima = await prossimaSeduta(repo, cur, v);
      const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
      const tempi = await repo.tempi();
      // (0.48.0) le sedute della scheda attuale si vedono subito, con la prossima in evidenza: un passaggio in meno
      const rigaSeduta = (s) => h('div', { class: `cell seduta-scheda${prossima.id === s.id ? ' prossima' : ''}` },
        h('a', { class: 'grow', href: `#/schede/${cur.id}?s=${s.id}`, style: 'color:inherit;text-decoration:none;min-height:44px' }, h('div', { class: 't' }, s.name), h('div', { class: 's' }, testiSeduta(s, { prossima, exMap, tempi }).testo)),
        iniziaBtn(ctx, cur, v, s, prossima));
      // (0.42.0) la scheda si apre toccandola (prima c'era anche «Apri»)
      const elencoAttuale = list(
        cell({ icon: 'schede', tint: 't-gym', tileLg: true, title: cur.name, bold: true, sub: [`${v.sessions.length} ${v.sessions.length === 1 ? 'seduta' : 'sedute'}`, days.length ? giorniTesto(days) : 'giorni non scelti'].join(' · '), href: `#/schede/${cur.id}` }),
        ...v.sessions.map(rigaSeduta));
      elencoAttuale.classList.add('evidenza');
      root.append(section('Scheda attuale', {}, elencoAttuale));
    }
    const others = programs.filter((p) => p.id !== cur?.id);
    if (others.length) root.append(section(cur ? 'Altre schede' : 'Le tue schede', {}, list(...others.map(rigaScheda))));
    // (0.42.0) i modi di creare una scheda stanno nel «+» in alto: niente riga che lo ripete
  }
  if (archived.length) {
    root.append(h('div', { class: 'sec' }, apribile('Archiviate', list(...archived.map((p) => cell({ title: p.name, sub: 'Archiviata', href: `#/schede/${p.id}` }))), { valore: String(archived.length) })));
  }
  return root;
}
export { list_ as list };

const ORIGINI = { manuale: 'creata a mano', ai: 'proposta di Claude', importata: 'importata', progressione: 'variazione motivata', ripristino: 'versione ripristinata' };

// Il registro del perché di ogni variazione applicata a una versione (che cosa, da cosa a cosa, quando e per quale motivo).
// Una versione della scheda: le variazioni con il motivo e, se non è quella attiva, come tornarci.
function mostraVersione(ctx, prog, ver, exMap) {
  const attiva = ver.id === prog.active.id;
  openSheet((close) => h('div', null, sheetBar(`Versione ${ver.number}`, { onClose: close }),
    ver.changeLog?.length ? list(...ver.changeLog.map((c) => cell({ title: testoVariazione(c, exMap), sub: `${formatDate(c.at.slice(0, 10))} · ${c.motivo}`, chevron: false }))) : null,
    list(...ver.sessions.map((s) => cell({ title: s.name, sub: s.exercises.map((pe) => `${exMap.get(pe.exerciseId)?.name || pe.exerciseId} ${pe.sets}×`).join(' · '), chevron: false }))),
    attiva || prog.archived ? null : h('button', { class: 'btn gray block mt-4', onClick: async () => {
      const nuova = await ctx.repo.ripristinaVersione(prog.id, ver.id);
      close();
      if (nuova) undoToast(`Sei tornato alla versione ${ver.number}`, async () => { await ctx.repo.annullaVersione(prog.id, nuova.id, prog.active.id); ctx.render(); });
      ctx.render();
    } }, icon('ripristina'), 'Torna a questa versione'),
    h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Le altre versioni e le sedute già svolte non si toccano.')), { label: `Versione ${ver.number}` });
}

// La vista scelta (Sedute · Analisi · Storia) resta la stessa se la pagina si ridisegna (per esempio dopo aver ignorato un controllo)
const vistaScheda = new Map();

// Sedute aperte nel dettaglio: all'inizio solo la prossima (o l'unica); le altre sono una riga.
const seduteAperte = new Map();

export async function detail(ctx, params) {
  const { repo, go } = ctx;
  const { id } = params;
  const prog = await repo.getProgram(id);
  if (!prog || prog.eliminata) return page({ title: 'Scheda', back: { href: '#/schede', label: 'Schede' } }, empty('info', 'Scheda non trovata', 'Forse è stata eliminata.'));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const v = prog.active;
  const isCurrent = !!prog.isCurrent;
  const tempi = await repo.tempi();
  const prossima = isCurrent && !prog.archived ? await prossimaSeduta(repo, prog, v) : null;
  // arrivando da una seduta dell'elenco (`?s=`) si apre quella, non la prossima
  const chiesta = v.sessions.find((x) => x.id === params.query?.get('s'))?.id;
  if (chiesta) { seduteAperte.set(prog.id, new Set([chiesta])); vistaScheda.set(prog.id, 'sedute'); }
  if (!seduteAperte.has(prog.id)) seduteAperte.set(prog.id, new Set([prossima?.id || v.sessions[0]?.id]));
  const aperte = seduteAperte.get(prog.id);
  const profilo = await repo.getProfile();
  const minutiDisponibili = Number(profilo.minutiSeduta) || null;
  const seduteRegistrate = (await repo.listWorkouts()).filter((w) => w.source?.programId === prog.id && w.status !== 'annullata');
  const haSedute = seduteRegistrate.length > 0;
  const analisi = prog.archived ? null : await sezioniScheda(ctx, prog, v, exMap);
  const root = page({ title: prog.name, sub: prog.goal || `Versione ${v.number}`, back: { href: '#/schede', label: 'Schede' }, actions: prog.archived ? [] : [navButton('Modifica', { href: `#/schede/${prog.id}/modifica` })] });

  if (prog.archived) root.append(h('div', { class: 'notice warn' }, icon('archivio'), h('div', { class: 'grow' }, 'Scheda archiviata. Lo storico delle sedute resta intatto.'), h('button', { class: 'btn sm gray', onClick: async () => { await repo.archiveProgram(prog.id, false); ctx.render(); } }, 'Ripristina')));

  // ---- Sedute: cosa devo fare. Lo stato in una riga, poi le sedute (quella che viene aperta, le altre da aprire)
  const vistaSedute = () => {
    const out = [];
    if (!prog.archived) {
      if (isCurrent) {
        out.push(list(rigaBlocco(ctx, prog, { giorni: v.sessions.some((x) => x.weekdays?.length) })));
      } else {
        out.push(h('div', { class: 'card' }, h('p', { class: 'small' }, prog.conclusa ? `Conclusa il ${formatDate(prog.conclusa)}. ` : '', 'Impostandola come attuale, le sue sedute diventano quelle proposte in Oggi e nel calendario.'),
          h('button', { class: 'btn primary block mt-3', onClick: async () => {
            // cambiando scheda si vede com'è andata quella che si lascia (e si può ancora annullare)
            const attuale = (await repo.listProgramsFull()).find((x) => x.isCurrent && !x.archived && x.id !== prog.id);
            if (attuale && (await resocontoPrimaDelCambio(ctx, attuale, prog)) !== 'cambia') return;
            await repo.setCurrentProgram(prog.id); toast('Impostata come scheda attuale'); ctx.render();
          } }, 'Imposta come attuale')));
      }
    }
    if (v.note) out.push(h('div', { class: 'notice info mt-3' }, icon('info'), h('div', null, v.note)));
    const sedute = h('div', { class: 'stack' });
    for (const s of v.sessions) {
      const { durata: d, testo } = testiSeduta(s, { prossima, exMap, tempi });
      const recenti = seduteRegistrate.filter((w) => w.status === 'completata' && w.source?.versionId === v.id && w.source?.sessionId === s.id && w.durationMin > 0 && !w.adattamento).slice(0, 3);
      const dettagliDurata = d ? list(
        cell({ title: 'Riscaldamento', value: `${d.riscaldamentoMin} min` }),
        ...d.blocchi.map((b) => cell({ title: b.nomi.join(' + '), value: b.secondi < 60 ? `${Math.round(b.secondi)} s` : `≈ ${Math.round(b.secondi / 60)} min` })),
        d.cambiMin ? cell({ title: 'Cambi di esercizio', value: `≈ ${d.cambiMin} min` }) : null,
        recenti.length ? cell({ title: 'Durate registrate di recente', value: recenti.map((w) => w.durationMin).join(' · ') + ' min' }) : null) : null;
      const sup = etichetteSuperset(s.exercises);
      const esercizi = [...s.exercises.map((pe, i) => {
        const ex = exMap.get(pe.exerciseId);
        // (0.42.0) superset come A1/A2 (B1/B2…) con una parentesi a sinistra, al posto di «superset con l'esercizio prima»
        return cell({ icon: miniatura(ex), title: ex?.name || pe.exerciseId, sub: [sup[i]?.etichetta, describePlan({ ...pe, abbinato: false }, ex?.measure), pe.intent].filter(Boolean).join(' · '), cls: sup[i] ? `ss ss-${sup[i].posto}` : '', onClick: () => ex && showExercise(ex) });
      }), d ? h('div', { class: 'cell durata-stimata' }, h('span', { class: 'foot grow' }, minutiDisponibili && d.secondi > minutiDisponibili * 60 ? `Durata stimata oltre i tuoi ${minutiDisponibili} minuti` : 'Come si arriva alla durata'), info('Durata stimata', dettagliDurata, tempi.nota, NOTA_DURATA)) : cell({ title: 'Nessun esercizio' })];
      const freccia = h('span', { class: 'apri', 'aria-hidden': 'true' }, icon('avanti'));
      const apri = h('button', { class: 'grow riga-apri', onClick: () => { if (aperte.has(s.id)) aperte.delete(s.id); else aperte.add(s.id); mostra(); } }, freccia,
        h('span', { class: 'grow' }, h('span', { class: 't' }, s.name), h('span', { class: 's' }, testo)));
      const mostra = () => { const si = aperte.has(s.id); apri.setAttribute('aria-expanded', String(si)); for (const r of esercizi) r.hidden = !si; };
      mostra();
      sedute.append(h('div', { class: 'list seduta-dettaglio' }, h('div', { class: 'cell testa-seduta' }, apri, prog.archived ? null : iniziaBtn(ctx, prog, v, s, prossima)), esercizi));
    }
    out.push(section('Sedute', {}, sedute));
    // com'è andata e progressione stanno subito sotto le sedute: sono le due domande che si fanno guardando la scheda
    const guarda = [
      haSedute ? cell({ icon: 'tendenza', tint: 't-gym', title: 'Com\'è andata', sub: 'Sedute, volume, carichi e test', href: `#/schede/${prog.id}/resoconto` }) : null,
      !prog.archived ? cell({ icon: 'regola', tint: 't-gym', title: 'Rivedi la progressione', sub: 'Che cosa cambiare e perché', href: `#/schede/${prog.id}/progressione` }) : null,
      !prog.archived ? cell({ icon: 'stella', tint: 't-gym', title: 'Migliora questa scheda', sub: 'Pochi cambi, ognuno con il perché', onClick: () => apriMigliora(ctx, prog.id) }) : null,
      isCurrent && !prog.archived ? cell({ icon: 'ripristina', tint: 't-gym', title: 'Nuovo blocco', sub: 'Riparti cambiando poco', onClick: () => apriNuovoBlocco(ctx, prog.id) }) : null,
    ].filter(Boolean);
    if (guarda.length) out.push(h('div', { class: 'sec' }, list(...guarda)));
    return out;
  };

  // ---- Analisi: volume, settimana scorsa, controlli, andamento, progressione
  const vistaAnalisi = () => analisi?.sezioni || [];

  // ---- Storia: com'è andata, versioni, archivia/elimina
  const vistaStoria = () => {
    const out = [];
    if (prog.versions.length > 1) {
      out.push(section('Versioni', {}, list(...[...prog.versions].reverse().map((ver) => cell({ title: `Versione ${ver.number}${ver.id === v.id ? ' · attiva' : ''}`, sub: `${formatDate(ver.createdAt.slice(0, 10))} · ${ver.sessions.length} sedute · ${ORIGINI[ver.origin] || ver.origin}${ver.changeLog?.length ? ` · ${ver.changeLog.length === 1 ? '1 variazione motivata' : `${ver.changeLog.length} variazioni motivate`}` : ''}`, onClick: () => mostraVersione(ctx, prog, ver, exMap) }))),
        groupF('Le sedute già registrate restano legate alla versione con cui sono state svolte.')));
    } else out.push(h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1)' }, `Versione ${v.number}, creata il ${formatDate(v.createdAt.slice(0, 10))} (${ORIGINI[v.origin] || v.origin}). Quando modifichi una scheda già usata, nasce una versione nuova.`));
    out.push(h('div', { class: 'sec' }, list(cell({ title: 'Duplica scheda', chevron: false, onClick: async () => {
      const nomi = (await repo.listPrograms({ withArchived: true })).map((p) => p.name);
      const { program } = await repo.createProgram({ name: nomeCopia(prog.name, nomi), goal: prog.goal, sessions: v.sessions.map((s) => duplicaSeduta(s, s.name, { giorni: true })) });
      toast('Copia creata: non è la scheda attuale'); go(`#/schede/${program.id}`);
    } }))));
    if (prog.archived) out.push(h('div', { class: 'sec' }, list(cell({ title: 'Elimina scheda', cls: 'danger', chevron: false, onClick: async () => {
      if (!(await askConfirm({ title: `Eliminare «${prog.name}»?`, text: 'Le sedute svolte, i carichi, i record, i test e i progressi restano com\'erano. Si elimina la scheda con le sue note e motivazioni. Resta solo una traccia minima (giorni e serie previste) perché calendario, costanza e volume delle settimane passate restano uguali. Potrai annullare subito dopo.', ok: 'Elimina', danger: true }))) return;
      const originale = await repo.eliminaScheda(prog.id);
      go('#/schede');
      if (originale) undoToast('Scheda eliminata', async () => { await repo.ripristinaEliminata(originale); ctx.render(); });
    } }))));
    else out.push(h('div', { class: 'sec' }, list(cell({ title: 'Archivia scheda', cls: 'danger', chevron: false, onClick: async () => {
      if (!(await askConfirm({ title: 'Archiviare la scheda?', text: 'Non viene cancellata e lo storico resta intatto. Le sedute previste si fermano a ieri. Potrai ripristinarla.', ok: 'Archivia', danger: true }))) return;
      await repo.archiveProgram(prog.id); go('#/schede');
    } }))));
    return out;
  };

  const viste = { sedute: vistaSedute, analisi: vistaAnalisi, storia: vistaStoria };
  let corrente = vistaScheda.get(prog.id);
  if (!viste[corrente] || (corrente === 'analisi' && prog.archived)) corrente = 'sedute';
  const corpo = h('div');
  const disegna = () => { replace(corpo, ...viste[corrente]()); };
  const etichettaAnalisi = analisi?.importanti ? `Analisi · ${analisi.importanti}` : 'Analisi';
  const voci = [['sedute', 'Sedute'], ...(analisi ? [['analisi', etichettaAnalisi]] : []), ['storia', 'Storia']];
  root.append(h('div', { class: 'mt-2' }, segmented(voci, corrente, (x) => { corrente = x; vistaScheda.set(prog.id, x); disegna(); }, 'Vista della scheda')), corpo);
  disegna();
  return root;
}

// ---- Modifica / creazione
// Bozza dalla creazione guidata (ui/guidata.js): l'editor la prende una volta sola, come scheda nuova non ancora salvata.
let bozzaGuidata = null;
export function apriBozza(bozza) { bozzaGuidata = bozza; }

export async function editor(ctx, params) {
  const { repo, go } = ctx;
  const id = params.id;
  const existing = id ? await repo.getProgram(id) : null;
  if (id && !existing) return page({ title: 'Scheda', back: { href: '#/schede', label: 'Schede' } }, empty('info', 'Scheda non trovata', ''));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const guidata = !existing ? bozzaGuidata : null;
  bozzaGuidata = null;
  const draft = existing
    ? { name: existing.name, goal: existing.goal, sessions: JSON.parse(JSON.stringify(existing.active.sessions)) }
    : guidata ? JSON.parse(JSON.stringify(guidata.draft)) : { name: '', goal: '', sessions: [emptySession(0, 'Seduta A')] };
  let dirty = !!guidata;
  const touch = () => { dirty = true; };
  const profiloEditor = await repo.getProfile();
  const impostazioniEditor = await repo.getSettings();
  const sostenutoEditor = volumeSostenuto(await repo.listWorkouts(), exMap, dateStr());
  const misureEditor = { ritmo: (await repo.tempi()).ritmo, oggi: dateStr(), gare: gareVicine(await repo.listEvents(), dateStr()) };
  // perché la prescrizione proposta ha quei numeri (solo per gli esercizi aggiunti ora: non si salva nella scheda)
  const perche = new Map(Object.entries(guidata?.perche || {}));

  const sessionsBox = h('div');
  // (0.48.0) sedute chiudibili: in una scheda già salvata con più sedute si parte dalla prima aperta, il resto è una riga
  const chiuse = new Set(existing && draft.sessions.length > 1 ? draft.sessions.slice(1).map((s) => s.id) : []);
  const riassunto = (s) => [giorniTesto(s.weekdays), `${s.exercises.length} ${s.exercises.length === 1 ? 'esercizio' : 'esercizi'}`].filter(Boolean).join(' · ');
  const statoControlli = h('div'); // riga «Controlli sulla scheda», aggiornata a ogni modifica
  const name = h('input', { type: 'text', value: draft.name, placeholder: 'Per esempio: Blocco di forza', 'aria-label': 'Nome della scheda', onInput: (e) => { draft.name = e.target.value; touch(); } });
  // (0.42.0) l'obiettivo va a capo e si vede per intero (un campo di una riga lo tagliava); resta una frase sola, senza a capo
  const adatta = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
  const goal = h('textarea', { rows: 1, class: 'campo-riga', placeholder: 'Obiettivo (facoltativo)', 'aria-label': 'Obiettivo', onInput: (e) => { const t = e.target.value.replace(/\n+/g, ' '); if (t !== e.target.value) e.target.value = t; draft.goal = t; adatta(e.target); touch(); } });
  goal.value = draft.goal || '';
  requestAnimationFrame(() => adatta(goal));
  // spostando un esercizio o una seduta gli elementi scivolano al loro posto (si vede che cosa si è mosso)
  const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; flip(sessionsBox, () => { [arr[i], arr[j]] = [arr[j], arr[i]]; touch(); draw(); }); };
  // un esercizio cambia posto nella seduta (trascinato, o con «Sposta su» e «Sposta giù»): i superset seguono solo se i due restano vicini
  function spostaEsercizio(s, da, a) {
    if (a < 0 || a >= s.exercises.length || a === da) return;
    const prima = s.exercises;
    const dopo = [...prima];
    dopo.splice(a, 0, ...dopo.splice(da, 1));
    const n = dopoSpostamento(prima, dopo);
    flip(sessionsBox, () => { s.exercises = n.exercises; touch(); draw(); });
    if (n.sciolti.length) toast(`Superset sciolto: ${n.sciolti.map((id) => exMap.get(id)?.name || id).join(', ')}`, { duration: 5200, action: { label: 'Annulla', fn: () => { s.exercises = prima; draw(); } } });
  }

  // Un superset vale solo tra due esercizi compatibili e vicini: dopo ogni spostamento, aggiunta, rimozione o cambio di recupero si ricontrolla.
  function ricontrollaSuperset() {
    const sciolti = [];
    for (const s of draft.sessions) {
      const n = normalizza(s.exercises, exMap);
      if (n.rimossi.length) { s.exercises = n.exercises; sciolti.push(...n.rimossi.map((r) => `${exMap.get(r.exerciseId)?.name || r.exerciseId}: ${r.motivo}`)); }
    }
    if (sciolti.length) { touch(); toast(`Superset sciolto. ${sciolti[0]}`, { duration: 5200 }); }
  }

  function draw() {
    draft.sessions.forEach((s, i) => { s.order = i; s.weekdays = s.weekdays || []; });
    ricontrollaSuperset();
    aggiornaControlli();
    replace(sessionsBox, ...draft.sessions.map((s, si) => h('div', { class: `card mt-3${chiuse.has(s.id) ? ' chiusa' : ''}`, 'data-flip': `s-${s.id}` },
      h('div', { class: 'row' },
        draft.sessions.length > 1 ? h('button', { class: 'iconbtn sm apri-seduta', 'aria-expanded': String(!chiuse.has(s.id)), 'aria-label': `${chiuse.has(s.id) ? 'Apri' : 'Chiudi'} ${s.name}`, onClick: () => { if (chiuse.has(s.id)) chiuse.delete(s.id); else chiuse.add(s.id); draw(); } }, icon('avanti')) : null,
        h('input', { type: 'text', class: 'grow fw-7', value: s.name, style: 'background:var(--surface-2)', 'aria-label': `Nome seduta ${si + 1}`, onInput: (e) => { s.name = e.target.value; touch(); } }),
        // le azioni della seduta (spostare, eliminare) stanno nel menu: accanto al nome si scrive, non si tocca per sbaglio
        h('button', { class: 'iconbtn sm', 'aria-label': `Altre azioni di ${s.name}`, onClick: async () => {
          const v = await chooseAction(s.name, [
            si > 0 ? { label: 'Sposta su', value: 'su', icon: 'su' } : null,
            si < draft.sessions.length - 1 ? { label: 'Sposta giù', value: 'giu', icon: 'giu' } : null,
            { label: 'Duplica la seduta', value: 'duplica', icon: 'piu' },
            { label: 'Elimina la seduta', value: 'elimina', icon: 'cestino', danger: true },
          ].filter(Boolean));
          if (v === 'duplica') {
            const copia = duplicaSeduta(s, nomeCopia(s.name, draft.sessions.map((x) => x.name)));
            draft.sessions.splice(si + 1, 0, copia); chiuse.delete(copia.id); touch(); draw();
            toast('Seduta duplicata: scegli i giorni');
          }
          if (v === 'su') move(draft.sessions, si, -1);
          if (v === 'giu') move(draft.sessions, si, 1);
          if (v === 'elimina') {
            if (s.exercises.length && !(await askConfirm({ title: `Eliminare «${s.name}»?`, text: 'Le sedute già registrate non cambiano.', ok: 'Elimina', danger: true }))) return;
            draft.sessions.splice(si, 1); touch(); draw();
          }
        } }, icon('menu'))),
      ...(chiuse.has(s.id) ? [h('p', { class: 'foot mt-2 riassunto-seduta' }, riassunto(s))] : [
      h('div', { class: 'flabel mt-4' }, 'Giorni della settimana'),
      h('div', { class: 'daypick', role: 'group', 'aria-label': `Giorni di ${s.name}` }, GIORNI_BREVI.map((g, gi) => {
        const wd = gi + 1;
        return h('button', { 'aria-pressed': String(s.weekdays.includes(wd)), 'aria-label': GIORNI_NOMI[gi], onClick: () => { s.weekdays = s.weekdays.includes(wd) ? s.weekdays.filter((x) => x !== wd) : [...s.weekdays, wd].sort(); touch(); draw(); } }, g);
      })),
      h('div', { class: 'list', style: 'margin:var(--sp-3) calc(-1 * var(--sp-4)) 0;border-radius:0;border-top:0.5px solid var(--sep);background:transparent' }, s.exercises.map((pe, ei) => {
        const ex = exMap.get(pe.exerciseId);
        const sup = etichetteSuperset(s.exercises);
        return h('div', { class: `cell has-ico pr-2${sup[ei] ? ` ss ss-${sup[ei].posto}` : ''}`, 'data-flip': `e-${pe.id}` }, miniatura(ex),
          h('button', { class: 'grow', style: 'background:none;border:0;text-align:left;color:inherit;padding:var(--sp-1) 0;min-height:44px', 'aria-label': `Modifica ${ex?.name}`, onClick: () => editPrescription(pe, ex, draw) },
            h('div', { class: 't' }, ex?.name || pe.exerciseId), h('div', { class: 's num' }, [sup[ei]?.etichetta, describePlan({ ...pe, abbinato: false }, ex?.measure)].filter(Boolean).join(' · '))),
          s.exercises.length > 1 ? maniglia({ nome: ex?.name || pe.exerciseId, chiave: pe.id, indice: ei, righe: () => [...sessionsBox.querySelectorAll(`[data-flip="s-${CSS.escape(s.id)}"] [data-flip^="e-"]`)], sposta: (da, a) => spostaEsercizio(s, da, a) }) : icon('avanti', 'chev'));
      })),
      h('button', { class: 'btn sm plain mt-2 pl-0', onClick: async () => {
        const ex = await pickExercise(repo, { title: `Aggiungi a «${s.name}»` });
        if (!ex) return;
        exMap.set(ex.id, ex);
        // prescrizione nel contesto del profilo (esperienza, fase, priorità): una proposta con il suo perché, sempre modificabile
        const consigliata = prescrizioneConsigliata(ex, { profilo: profiloEditor });
        const pe = consigliata.pe;
        perche.set(pe.id, consigliata);
        s.exercises.push(pe); touch(); draw();
        editPrescription(pe, ex, draw);
      } }, icon('piu'), 'Aggiungi esercizio')]))),
    h('button', { class: 'btn gray block mt-3', onClick: () => { draft.sessions.push(emptySession(draft.sessions.length, `Seduta ${String.fromCharCode(65 + draft.sessions.length)}`)); touch(); draw(); } }, icon('piu'), 'Aggiungi seduta'));
  }

  // «Superset con l'esercizio sopra»: l'interruttore c'è solo se la coppia è sensata; altrimenti si dice perché no.
  function supersetRiga(pe) {
    const sess = draft.sessions.find((x) => x.exercises.includes(pe));
    const i = sess ? sess.exercises.indexOf(pe) : -1;
    const prev = i > 0 ? sess.exercises[i - 1] : null;
    if (!prev) return null; // il primo della seduta non ha nessuno sopra
    const exPrev = exMap.get(prev.exerciseId);
    const nome = 'Superset';
    const sopra = `Con ${exPrev?.name || 'l\'esercizio sopra'}`;
    const c = prev.abbinato ? { ok: false, motivo: 'Un superset è di due esercizi: quello sopra è già in coppia con il suo precedente.' } : compatibili(exPrev, prev, exMap.get(pe.exerciseId), pe);
    if (!c.ok && !pe.abbinato) return riga(nome, h('span', { class: 'v' }, 'Non consigliato'), { sub: sopra, spiega: c.motivo });
    return rigaInterruttore(nome, pe.abbinato, (v) => { if (v) pe.abbinato = true; else delete pe.abbinato; touch(); }, c.ok
      ? { sub: sopra, spiega: 'Le serie si alternano: una dell\'uno, una dell\'altro, e un solo recupero a fine giro (il più lungo dei due). Il recupero scelto qui conta per il giro.' }
      : { sub: `Non più valido: ${c.motivo} Verrà sciolto.` });
  }

  // «Perché questi numeri»: le ragioni della proposta, con la provenienza di ciascuna, e gli avvisi
  function perchePrescrizione(c) {
    return [h('ul', { class: 'foot elenco-motivi' }, c.motivi.map((m) => h('li', null, `${m.testo} `, h('span', { class: 'fs-cap' }, `[${m.fonte}]`)))),
      c.avvisi.length ? h('div', { class: 'notice warn mt-2' }, icon('attenzione'), h('div', null, c.avvisi.map((a) => a.testo).join(' '))) : null,
      h('p', { class: 'foot mt-2' }, `${c.affidabilita === 'documento' ? 'Base dai documenti' : 'Base orientativa'}: è una proposta di partenza, cambia pure i valori.`)];
  }

  const prescrizioniSalvate = new Map((existing?.active.sessions || []).flatMap((s) => s.exercises.map((pe) => [pe.id, pe])));

  function errorePrescrizione(pe, ex) {
    const precedente = prescrizioniSalvate.get(pe.id);
    const campi = ['sets', 'repsMin', 'repsMax', 'durationMin', 'durationMax', 'restSec'];
    const diverse = erroreSerieDiverse(pe, ex?.measure);
    if (diverse) return diverse;
    if (pe.tenuta?.ritmo && !ritmoDi(pe)) return 'Controlla le contrazioni: da 2 a 30, ognuna da 1 a 30 secondi, con la pausa da 1 a 30 secondi.';
    if (precedente && campi.every((k) => pe[k] === precedente[k])) return null;
    return erroreCampiPrescrizione(pe, ex?.measure === 'time' || ex?.measure === 'kg_time');
  }

  // Il pannello di un esercizio (0.59.0): i numeri si cambiano con «−» e «+» (o si scrivono), le scelte stanno in un elenco solo con la spiegazione
  // dietro «ⓘ», ciò che è facoltativo si apre. Prima erano campi da scrivere con la tastiera e testi lunghi tra un interruttore e l'altro.
  function editPrescription(pe, ex, redraw) {
    const time = ex?.measure === 'time' || ex?.measure === 'kg_time';
    openSheet((close) => {
      // riga di riepilogo: si legge subito che cosa prevede la prescrizione, anche con le serie differenziate
      const riepilogo = h('p', { class: 'foot riepilogo-serie num', 'aria-live': 'polite' });
      const aggiorna = () => { riepilogo.textContent = describePlan({ ...pe, abbinato: false }, ex?.measure); };
      const numero = (etichetta, dove, key, opzioni = {}) => rigaNumero(etichetta, { min: 1, ...opzioni, valore: dove()[key] ?? null, onChange: (v, daTocco) => { dove()[key] = v; touch(); opzioni.poi?.(v, daTocco); aggiorna(); } });
      const [kMin, kMax, limite] = time ? ['durationMin', 'durationMax', 3600] : ['repsMin', 'repsMax', 100];
      const passo = time ? 5 : 1;
      const suPe = () => pe;
      const suRitmo = () => pe.tenuta.ritmo;
      const recupero = () => rigaNumero('Recupero', { valore: pe.restSec ?? null, passo: 15, max: 1800, mostra: tempoBreve, leggi: leggiTempo, nome: 'Recupero in secondi', onChange: (v) => { pe.restSec = v; touch(); aggiorna(); } });
      const sforzo = () => riga('RPE obiettivo', h('select', { class: 'scelta', 'aria-label': 'RPE obiettivo', onChange: (e) => { pe.rpe = e.target.value ? Number(e.target.value) : null; touch(); aggiorna(); } },
        h('option', { value: '' }, 'Nessuno'), [6, 7, 8, 9, 10].map((v) => h('option', { value: String(v), selected: pe.rpe === v }, String(v)))));
      const campi = h('div');
      function disegnaCampi() {
        const serie = numero('Serie', suPe, 'sets', { max: 20 });
        if (pe.tenuta?.ritmo) {
          // con un ritmo (contrazioni ripetute) la durata della serie si calcola: si scrivono contrazioni, secondi e pausa
          pe.tenuta = { ...pe.tenuta, ritmo: { ...pe.tenuta.ritmo } };
          const poi = () => { const r = ritmoDi(pe); if (r) pe.durationMin = pe.durationMax = durataRitmo(r); };
          replace(campi, list(serie, numero('Contrazioni', suRitmo, 'n', { max: 30, poi }), numero('Forti (s)', suRitmo, 'su', { max: 30, poi }), numero('Pausa (s)', suRitmo, 'giu', { max: 30, poi }), sforzo(), recupero()));
          return;
        }
        // con «−» e «+» il minimo e il massimo non si scavalcano: l'altro numero segue (scrivendo a mano decide l'utente, l'errore si vede su «Fine»)
        const min = numero(time ? 'Secondi, da' : 'Ripetizioni, da', suPe, kMin, { passo, max: limite, poi: (v, daTocco) => { if (daTocco && pe[kMax] != null && v > pe[kMax]) { pe[kMax] = v; max.imposta(v); } } });
        const max = numero(time ? 'Secondi, a' : 'Ripetizioni, a', suPe, kMax, { passo, max: limite, poi: (v, daTocco) => { if (daTocco && pe[kMin] != null && v < pe[kMin]) { pe[kMin] = v; min.imposta(v); } } });
        replace(campi, list(serie, min, max, sforzo(), recupero()));
      }

      // tenute: lo scopo propone la dose, la posizione si scrive perché i progressi si confrontano solo a parità di posizione
      const scopi = scopiPer(ex);
      const tenutaBox = h('div');
      const disegnaTenuta = () => {
        const scopo = scopi.find((k) => k.id === pe.tenuta?.scopo);
        replace(tenutaBox, scopi.length ? [
          groupH('Scopo della tenuta', 'Lo scopo propone la dose, poi la cambi come vuoi. I progressi si confrontano solo a parità di posizione.'),
          h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Scopo della tenuta' }, scopi.map((k) => h('button', { class: 'chip', 'aria-pressed': String(pe.tenuta?.scopo === k.id), onClick: () => {
            if (pe.tenuta?.scopo === k.id) delete pe.tenuta; // un secondo tocco toglie lo scopo, la dose resta
            else applicaScopo(pe, k.id);
            touch(); disegnaCampi(); disegnaTenuta(); aggiorna();
          } }, k.label))),
          pe.tenuta ? [h('p', { class: 'foot mt-2 ml-1' }, `${scopo?.nota || ''} Dose ${scopo?.fonte === 'documento' ? 'orientativa, dalle revisioni' : 'orientativa, scelta dell\'app'}.`),
            h('div', { class: 'mt-2' }, list(riga('Posizione', h('select', { class: 'scelta', 'aria-label': 'Posizione della tenuta', onChange: (e) => { const { posizione, ...resto } = pe.tenuta; pe.tenuta = { ...resto, ...(e.target.value ? { posizione: e.target.value } : {}) }; touch(); aggiorna(); } },
              h('option', { value: '' }, 'Non indicata'), scopi[0].posizioni.map((x) => h('option', { value: x, selected: pe.tenuta.posizione === x }, x))))))] : null].flat().filter(Boolean) : []);
      };

      // scelte: le ultime serie più leggere (solo con un carico da ridurre: per esempio 1 × 3 pesante e poi 3 × 5 al 90%), l'ultima libera,
      // le serie per lato, il superset con l'esercizio sopra
      const scelte = h('div');
      const suLeggere = () => { pe.leggere = { ...pe.leggere }; return pe.leggere; };
      const disegnaScelte = () => {
        const righe = [
          ammetteLeggere(ex?.measure) ? rigaInterruttore('Ultime serie più leggere', pe.leggere, (v) => {
            if (v) {
              if (!(pe.sets >= 2)) pe.sets = 4; // serve almeno una serie pesante e una leggera
              pe.leggere = { sets: Math.max(1, pe.sets - 1), repsMin: pe.repsMin, repsMax: pe.repsMax, pct: par('serie.leggeraPctProposta') };
            } else delete pe.leggere;
            touch(); disegnaCampi(); disegnaScelte(); aggiorna();
          }, { spiega: 'Le serie leggere sono le ultime, comprese in «Serie», al «Carico %» di quelle pesanti. La progressione guarda solo le pesanti.' }) : null,
          ...(pe.leggere ? [numero('Serie leggere', suLeggere, 'sets', { max: 19 }), numero('Ripetizioni leggere, da', suLeggere, 'repsMin', { max: 100 }), numero('Ripetizioni leggere, a', suLeggere, 'repsMax', { max: 100 }), numero('Carico %', suLeggere, 'pct', { passo: 5, max: 100 })] : []),
          ammetteLibera(ex?.measure) ? rigaInterruttore('Ultima serie libera', pe.ultimaLibera, (v) => { if (v) pe.ultimaLibera = true; else delete pe.ultimaLibera; touch(); aggiorna(); }, { spiega: 'Quante ripetizioni riesci con buona tecnica.' }) : null,
          ex?.laterality === 'unilaterale' ? rigaInterruttore('Serie per lato', pe.perLato, (v) => { pe.perLato = v; touch(); aggiorna(); }, { spiega: 'Acceso: 3 serie sono 3 per gamba (Dx e Sx a turno). Spento: le serie sono righe totali, come nelle schede precedenti.' }) : null,
          supersetRiga(pe)].filter(Boolean);
        replace(scelte, righe.length ? h('div', { class: 'mt-4' }, list(...righe)) : null);
      };
      disegnaCampi(); disegnaTenuta(); disegnaScelte(); aggiorna();

      const txt = (label, key, ph = '', area = false) => h('label', { class: 'field' }, h('span', null, label), h(area ? 'textarea' : 'input', { type: 'text', value: pe[key] || '', placeholder: ph, onInput: (e) => { pe[key] = e.target.value; touch(); } }, area ? pe[key] || '' : null));
      pe.alternatives ||= [];
      const alts = h('div', { class: 'chips wrap' });
      const drawAlts = () => replace(alts, ...pe.alternatives.map((a, i) => h('button', { class: 'chip', onClick: () => { pe.alternatives.splice(i, 1); touch(); drawAlts(); }, 'aria-label': `Togli alternativa ${exMap.get(a)?.name}` }, exMap.get(a)?.name || a, icon('chiudi'))),
        h('button', { class: 'chip', onClick: async () => {
          const a = await pickExercise(repo, { title: 'Aggiungi alternativa', prefer: preferitiPerSostituzione(ex, [...exMap.values()]), exclude: [pe.exerciseId, ...pe.alternatives] });
          if (a) { exMap.set(a.id, a); pe.alternatives.push(a.id); touch(); drawAlts(); }
        }, 'aria-label': 'Aggiungi alternativa' }, icon('piu'), 'Aggiungi'));
      drawAlts();
      const compilati = ['intent', 'loadCriterion', 'progression', 'rationale', 'note'].filter((k) => (pe[k] || '').trim()).length + (pe.ruolo ? 1 : 0);
      const dettagli = () => h('div', null,
        h('label', { class: 'field' }, h('span', null, 'Ruolo nella scheda'), h('select', { 'aria-label': 'Ruolo nella scheda', onChange: (e) => { if (e.target.value) pe.ruolo = e.target.value; else delete pe.ruolo; touch(); } },
          h('option', { value: '' }, `Come nel catalogo (${RUOLI[ruoloDi(ex)]})`), Object.entries(RUOLI).map(([k, v]) => h('option', { value: k, selected: pe.ruolo === k }, v)))),
        h('p', { class: 'foot', style: 'margin:0 0 var(--sp-2)' }, `${RUOLI_CONTINUI.includes(pe.ruolo || ruoloDi(ex)) ? 'Principale, di potenza e di prevenzione restano stabili tra le versioni: si cambiano solo con un motivo.' : 'Complementare o di mobilità: può variare più liberamente.'}`),
        txt('Intento / esecuzione', 'intent', 'Per esempio: concentrica esplosiva'),
        txt('Come scegliere il carico', 'loadCriterion', 'Per esempio: 2–3 ripetizioni in riserva'),
        txt('Progressione', 'progression', 'Quando e come aumentare o ridurre', true),
        txt('Perché questo esercizio', 'rationale', 'Capacità allenata'),
        txt('Note tecniche', 'note', '', true));
      const done = () => {
        const errore = errorePrescrizione(pe, ex);
        if (errore) { toast(errore); return; }
        close(); redraw();
      };
      // posto dell'esercizio nella seduta: si sposta anche da qui (nella riga c'è la maniglia da trascinare)
      const sess = draft.sessions.find((x) => x.exercises.includes(pe));
      const ei = sess ? sess.exercises.indexOf(pe) : -1;
      const perQuesti = perche.get(pe.id);
      return h('div', null, sheetBar(ex?.name || 'Esercizio', { onDone: done }),
        riepilogo, campi, tenutaBox, scelte,
        h('div', { class: 'mt-4' }, elencoApribile([
          perQuesti ? ['Perché questi numeri', () => perchePrescrizione(perQuesti)] : null,
          ['Alternative', () => alts, { valore: pe.alternatives.length ? String(pe.alternatives.length) : 'Nessuna' }],
          ['Dettagli facoltativi', dettagli, { valore: compilati ? `${compilati} ${compilati === 1 ? 'compilato' : 'compilati'}` : 'Nessuno' }],
        ].filter(Boolean))),
        sess ? h('div', { class: 'grid2 mt-4' },
          h('button', { class: 'btn gray', 'aria-label': 'Sposta su', disabled: ei === 0, onClick: () => { close(); spostaEsercizio(sess, ei, ei - 1); } }, icon('su'), 'Sposta su'),
          h('button', { class: 'btn gray', 'aria-label': 'Sposta giù', disabled: ei === sess.exercises.length - 1, onClick: () => { close(); spostaEsercizio(sess, ei, ei + 1); } }, icon('giu'), 'Sposta giù')) : null,
        sess ? h('button', { class: 'btn danger block mt-3', 'aria-label': `Togli ${ex?.name}`, onClick: () => {
          close();
          const [tolto] = sess.exercises.splice(ei, 1); touch(); redraw();
          undoToast(`${ex?.name || 'Esercizio'} tolto`, () => { sess.exercises.splice(Math.min(ei, sess.exercises.length), 0, tolto); touch(); redraw(); });
        } }, 'Togli dalla seduta') : null);
    }, { label: ex?.name });
  }

  function erroreScheda(sedute) {
    for (const s of sedute) {
      for (const pe of s.exercises) {
        const ex = exMap.get(pe.exerciseId);
        const errore = errorePrescrizione(pe, ex);
        if (errore) return `${ex?.name || pe.exerciseId}: ${errore}`;
      }
    }
    return null;
  }

  // i controlli della scheda in costruzione (gli stessi della scheda salvata e delle proposte di Claude): una riga di stato, un tocco per il dettaglio
  const controlliDellaBozza = () => {
    const sessions = draft.sessions.filter((x) => x.exercises.length);
    if (!sessions.length) return null;
    return controlliProgramma({ version: { sessions }, exMap, profile: profiloEditor, ignorati: existing?.controlliIgnorati || [], recuperoPredefinito: impostazioniEditor.restDefaultSec, sostenuto: sostenutoEditor, misure: misureEditor });
  };
  function aggiornaControlli() {
    const c = controlliDellaBozza();
    if (!c) { replace(statoControlli, null); return; }
    const attivi = c.filter((x) => !x.ignorato);
    const n = (l) => attivi.filter((x) => x.livello === l).length;
    const parti = [n('importante') ? `${n('importante')} ${n('importante') === 1 ? 'importante' : 'importanti'}` : null, n('avviso') ? `${n('avviso')} ${n('avviso') === 1 ? 'avviso' : 'avvisi'}` : null, n('suggerimento') ? `${n('suggerimento')} ${n('suggerimento') === 1 ? 'suggerimento' : 'suggerimenti'}` : null].filter(Boolean);
    replace(statoControlli, h('div', { class: 'list mt-3' }, cell({ icon: n('importante') ? 'attenzione' : 'spunta', tint: n('importante') ? 't-torneo' : 't-gym', title: 'Controlli sulla scheda', sub: parti.length ? parti.join(' · ') : 'Nessuna segnalazione', onClick: controlla })));
  }
  async function controlla() {
    const sessions = draft.sessions.filter((x) => x.exercises.length);
    if (!sessions.length) { toast('Aggiungi almeno un esercizio'); return; }
    const errore = erroreScheda(sessions);
    if (errore) { toast(errore); return; }
    const controlli = controlliDellaBozza();
    openSheet((close) => h('div', null, sheetBar('Controlli sulla scheda', { onClose: close }),
      elencoControlli(controlli, existing ? { repo, programId: existing.id, aggiorna: () => { close(); controlla(); } } : {}),
      h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'Sono segnalazioni, non divieti: la scheda è tua.'),
      existing ? null : h('p', { class: 'foot mt-2' }, 'Per ignorare un controllo con un motivo, salva prima la scheda.')),
    { label: 'Controlli sulla scheda' });
  }

  async function save() {
    if (!draft.name.trim()) { toast('Dai un nome alla scheda'); name.focus(); return; }
    if (!draft.sessions.some((s) => s.exercises.length)) { toast('Aggiungi almeno un esercizio'); return; }
    const errore = erroreScheda(draft.sessions);
    if (errore) { toast(errore); return; }
    draft.sessions = draft.sessions.filter((s) => s.exercises.length || draft.sessions.length === 1);
    try {
      if (existing) {
        const ver = await repo.saveProgramVersion(existing.id, { name: draft.name, goal: draft.goal, sessions: draft.sessions });
        toast(ver.number > existing.active.number ? `Salvata come versione ${ver.number}` : 'Scheda salvata');
        dirty = false; go(`#/schede/${existing.id}`);
      } else {
        const { program } = await repo.createProgram({ name: draft.name, goal: draft.goal, sessions: draft.sessions });
        if (!(await repo.listPrograms()).some((p) => p.isCurrent)) await repo.setCurrentProgram(program.id);
        toast('Scheda creata'); dirty = false; go(`#/schede/${program.id}`);
      }
    } catch (e) { console.error(e); toast('Non riesco a salvare: riprova'); }
  }
  const back = async () => {
    if (dirty && !(await askConfirm({ title: 'Uscire senza salvare?', text: 'Le modifiche a questa scheda andranno perse.', ok: 'Esci senza salvare', cancel: 'Resta', danger: true }))) return;
    location.hash = existing ? `#/schede/${existing.id}` : '#/schede';
  };
  const root = page({ title: existing ? 'Modifica scheda' : 'Nuova scheda', large: false, back: { onClick: back, label: 'Annulla' }, actions: [navButton('Salva', { onClick: save, strong: true })] },
    h('div', { style: 'height:8px' }),
    h('label', { class: 'field' }, h('span', null, 'Nome'), name),
    h('label', { class: 'field' }, h('span', null, 'Obiettivo'), goal),
    guidata ? h('div', { class: 'notice info mt-2' }, icon('info'), h('div', null, h('b', null, 'Bozza dalla creazione guidata. '), 'Non è ancora salvata: cambia esercizi, serie e giorni come vuoi, poi tocca «Salva». Sotto ogni esercizio, «Perché questi numeri» spiega la proposta.')) : null,
    statoControlli,
    sessionsBox,
    existing ? h('p', { class: 'foot mt-3 ml-1' }, 'Se hai già usato questa versione, salvando ne nasce una nuova: le sedute passate non cambiano.') : null);
  draw();
  return root;
}

// ---- Importazione di una scheda da testo JSON
const ESEMPIO = {
  name: 'Esempio di formato',
  goal: 'Esempio: non è una scheda consigliata',
  sessions: [{ name: 'Seduta A', weekdays: [1, 4], exercises: [
    { exerciseId: 'goblet_squat', sets: 3, repsMin: 6, repsMax: 8, rpe: 7, restSec: 120, rationale: 'Forza di base degli arti inferiori' },
    { exerciseId: 'side_plank', sets: 2, perLato: true, durationMin: 20, durationMax: 30 },
  ] }],
};

export async function importa(ctx) {
  const { repo, go } = ctx;
  const tutti = await repo.listExercises({ withArchived: true });
  const known = new Set(tutti.map((e) => e.id));
  const exMap = new Map(tutti.map((e) => [e.id, e]));
  let result = null;
  const ta = h('textarea', { class: 'fs-sub', style: 'min-height:200px;font-family:ui-monospace,Menlo,monospace', placeholder: 'Incolla qui il testo JSON della scheda', 'aria-label': 'Testo della scheda', spellcheck: 'false' });
  const out = h('div', { class: 'mt-3' });
  const check = () => {
    result = null;
    const raw = ta.value.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    if (!raw) { replace(out, h('div', { class: 'notice warn' }, icon('info'), h('div', null, 'Incolla prima il testo della scheda.'))); return; }
    let obj;
    try { obj = JSON.parse(raw); } catch { replace(out, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, 'Il testo non è un JSON valido. Controlla di averlo copiato per intero.'))); return; }
    const r = validateProgramDraft(obj, known, exMap);
    if (!r.ok) { replace(out, h('div', { class: 'notice danger' }, icon('attenzione'), h('div', null, h('b', null, 'Non posso importarla:'), h('ul', { class: 'pl-4', style: 'margin:var(--sp-2) 0 0' }, r.errors.map((e) => h('li', null, e)))))); return; }
    result = r.program;
    const nEx = r.program.sessions.reduce((t, s) => t + s.exercises.length, 0);
    replace(out, h('div', { class: 'card' }, h('h3', null, r.program.name), h('p', { class: 'muted mt-1' }, `${r.program.sessions.length} sedute · ${nEx} esercizi`),
      h('p', { class: 'foot mt-2' }, 'Verrà aggiunta come nuova scheda, senza modificare quelle esistenti.')),
      r.avvisi.length ? h('div', { class: 'notice warn mt-3' }, icon('attenzione'), h('div', null, h('b', null, 'Alcuni superset non sono stati applicati:'), h('ul', { class: 'pl-4', style: 'margin:var(--sp-2) 0 0' }, r.avvisi.map((x) => h('li', null, x))))) : null,
      h('button', { class: 'btn primary block mt-3', onClick: async () => {
        const { program } = await repo.createProgram({ ...result, origin: 'importata' });
        toast('Scheda importata'); go(`#/schede/${program.id}`);
      } }, 'Importa come nuova scheda'));
  };
  return page({ title: 'Importa scheda', back: { href: '#/schede', label: 'Schede' } },
    h('p', { class: 'muted mb-3' }, 'Incolla una scheda nel formato dell\'app. La controllo prima di importarla: non sostituisce mai quelle che hai.'),
    ta,
    h('div', { class: 'row mt-3' },
      h('button', { class: 'btn primary grow', onClick: check }, 'Controlla'),
      h('button', { class: 'btn gray grow', onClick: () => { ta.value = JSON.stringify(ESEMPIO, null, 2); check(); } }, 'Mostra esempio')),
    out);
}
