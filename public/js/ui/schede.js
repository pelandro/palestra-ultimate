// Schede: elenco, dettaglio, modifica (con giorni della settimana) e importazione.
import { testoVariazione } from '../core/progressione.js';
import { scopiPer, applicaScopo, ritmoDi, durataRitmo } from '../core/isometrie.js';
import { rigaBlocco } from './blocco.js';
import { apriNuovoBlocco } from './nuovoBlocco.js';
import { h, icon, empty, page, section, list, cell, navButton, segLinks, segmented, toast, openSheet, sheetBar, askConfirm, chooseAction, groupF, switchEl, cardHead, info } from './kit.js';
import { replace } from './dom.js';
import { emptySession, describePlan, erroreCampiPrescrizione, validateProgramDraft, nextSessionIndex, duplicaSeduta, nomeCopia } from '../core/programs.js';
import { nextPlanned } from '../core/pianificazione.js';
import { loadData, planFor, openOccurrence, avviaSedutaScheda } from './azioni.js';
import { durataSeduta, NOTA_DURATA } from '../core/durata.js';
import { showExercise, CAT_ICON, undoToast } from './comuni.js';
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
import { compatibili, normalizza } from '../core/superset.js';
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
    const riga = (p) => {
      const v = versioneDi(p);
      const days = [...new Set(v.sessions.flatMap((x) => x.weekdays || []))];
      return cell({ icon: 'schede', tint: 't-gym', tileLg: true, title: p.name, bold: true,
        sub: [`${v.sessions.length} ${v.sessions.length === 1 ? 'seduta' : 'sedute'}`, p.conclusa ? `conclusa il ${formatDate(p.conclusa)}` : days.length ? giorniTesto(days) : 'giorni non scelti'].join(' · '), href: `#/schede/${p.id}` });
    };
    if (cur) {
      // la scheda attuale in grande, con la prossima seduta e un tocco per iniziarla
      const v = versioneDi(cur);
      const days = [...new Set(v.sessions.flatMap((x) => x.weekdays || []))];
      const oggi = dateStr();
      const data = await loadData(repo);
      const piano = planFor(data, oggi, addDays(oggi, 14), oggi);
      const occ = nextPlanned(piano.items.filter((o) => o.programId === cur.id), oggi);
      const idx = nextSessionIndex(v, data.workouts, cur.id);
      const prossimaId = occ ? occ.sessionId : v.sessions[idx]?.id;
      const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
      const impostazioni = await repo.getSettings();
      // (0.48.0) le sedute della scheda attuale si vedono subito, con la prossima in evidenza: un passaggio in meno
      const quando = (s) => {
        if (s.id !== prossimaId) return null;
        if (!occ) return 'Prossima';
        return occ.date === oggi ? 'Oggi' : capitalize(GIORNI_NOMI[isoWeekday(occ.date) - 1]);
      };
      const rigaSeduta = (s) => {
        const prossima = s.id === prossimaId;
        const min = s.exercises.length ? durataSeduta(s, exMap, { recuperoPredefinito: impostazioni.restDefaultSec }).minuti : null;
        const inizia = () => (prossima && occ ? openOccurrence(ctx, occ) : avviaSedutaScheda(ctx, cur.id, v.id, s.id));
        const sotto = [quando(s), s.weekdays?.length ? giorniTesto(s.weekdays) : null, `${s.exercises.length} ${s.exercises.length === 1 ? 'esercizio' : 'esercizi'}`, min ? `≈ ${min} min` : null].filter(Boolean).join(' · ');
        return h('div', { class: `cell seduta-scheda${prossima ? ' prossima' : ''}` },
          h('a', { class: 'grow', href: `#/schede/${cur.id}`, style: 'color:inherit;text-decoration:none;min-height:44px' }, h('div', { class: 't' }, s.name), h('div', { class: 's' }, sotto)),
          s.exercises.length ? h('button', { class: prossima ? 'btn primary sm' : 'btn sm plain', 'aria-label': `Inizia ${s.name}`, onClick: inizia }, icon('play'), 'Inizia') : null);
      };
      // (0.42.0) la scheda si apre toccandola (prima c'era anche «Apri»)
      root.append(section('Scheda attuale', {}, list(
        cell({ icon: 'schede', tint: 't-gym', tileLg: true, title: cur.name, bold: true, sub: [`${v.sessions.length} ${v.sessions.length === 1 ? 'seduta' : 'sedute'}`, days.length ? giorniTesto(days) : 'giorni non scelti'].join(' · '), href: `#/schede/${cur.id}` }),
        ...v.sessions.map(rigaSeduta))));
    }
    const others = programs.filter((p) => p.id !== cur?.id);
    if (others.length) root.append(section(cur ? 'Altre schede' : 'Le tue schede', {}, list(...others.map(riga))));
    // (0.42.0) i modi di creare una scheda stanno nel «+» in alto: niente riga che lo ripete
  }
  if (archived.length) {
    const box = h('div', { class: 'mt-2', hidden: true }, list(...archived.map((p) => cell({ title: p.name, sub: 'Archiviata', href: `#/schede/${p.id}` }))));
    const etichetta = `Archiviate (${archived.length})`;
    root.append(h('div', { class: 'sec' }, h('button', { class: 'btn sm plain pl-1', 'aria-expanded': 'false', onClick: (ev) => { box.hidden = !box.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!box.hidden)); ev.currentTarget.textContent = box.hidden ? etichetta : `Nascondi archiviate`; } }, etichetta), box));
  }
  return root;
}
export { list_ as list };

// Superset della seduta come lettere: la prima coppia A1/A2, la seconda B1/B2… (`abbinato` sta sulla seconda prescrizione).
function etichetteSuperset(esercizi) {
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

const ORIGINI = { manuale: 'creata a mano', ai: 'proposta di Claude', importata: 'importata', progressione: 'variazione motivata' };

// Il registro del perché di ogni variazione applicata a una versione (che cosa, da cosa a cosa, quando e per quale motivo).
function mostraVariazioni(ver, exMap) {
  openSheet((close) => h('div', null, sheetBar(`Versione ${ver.number}`, { onDone: close, doneLabel: 'Chiudi' }),
    list(...ver.changeLog.map((c) => cell({ title: testoVariazione(c, exMap), sub: `${formatDate(c.at.slice(0, 10))} · ${c.motivo}`, chevron: false }))),
    h('p', { class: 'foot', style: 'margin:var(--sp-2) var(--sp-1) 0' }, 'La versione precedente e le sedute già svolte non sono state toccate.')), { label: 'Variazioni della versione' });
}

// La vista scelta (Sedute · Analisi · Storia) resta la stessa se la pagina si ridisegna (per esempio dopo aver ignorato un controllo)
const vistaScheda = new Map();

// Giorni della seduta come sette pallini: pieni i giorni scelti (colore e forma, non solo colore)
const giorniPallini = (wd = []) => h('span', { class: 'gg', role: 'img', 'aria-label': wd.length ? `Giorni: ${[...wd].sort().map((d) => GIORNI_NOMI[d - 1]).join(', ')}` : 'Giorni non scelti' },
  GIORNI_BREVI.map((g, i) => h('i', { class: wd.includes(i + 1) ? 'on' : '', 'aria-hidden': 'true' }, g.slice(0, 1).toUpperCase())));

export async function detail(ctx, { id }) {
  const { repo, go } = ctx;
  const prog = await repo.getProgram(id);
  if (!prog || prog.eliminata) return page({ title: 'Scheda', back: { href: '#/schede', label: 'Schede' } }, empty('info', 'Scheda non trovata', 'Forse è stata eliminata.'));
  const exMap = new Map((await repo.listExercises({ withArchived: true })).map((e) => [e.id, e]));
  const v = prog.active;
  const isCurrent = !!prog.isCurrent;
  const open = (prog.planPeriods || []).find((p) => !p.end);
  const settings = await repo.getSettings();
  const profilo = await repo.getProfile();
  const minutiDisponibili = Number(profilo.minutiSeduta) || null;
  const seduteRegistrate = (await repo.listWorkouts()).filter((w) => w.source?.programId === prog.id && w.status !== 'annullata');
  const haSedute = seduteRegistrate.length > 0;
  const analisi = prog.archived ? null : await sezioniScheda(ctx, prog, v, exMap);
  const root = page({ title: prog.name, sub: prog.goal || `Versione ${v.number}`, back: { href: '#/schede', label: 'Schede' }, actions: prog.archived ? [] : [navButton('Modifica', { href: `#/schede/${prog.id}/modifica` })] });

  if (prog.archived) root.append(h('div', { class: 'notice warn' }, icon('archivio'), h('div', { class: 'grow' }, 'Scheda archiviata. Lo storico delle sedute resta intatto.'), h('button', { class: 'btn sm gray', onClick: async () => { await repo.archiveProgram(prog.id, false); ctx.render(); } }, 'Ripristina')));

  // ---- Sedute: cosa devo fare (stato in una riga, poi le sedute con giorni, durata e «Inizia»)
  const vistaSedute = () => {
    const out = [];
    if (!prog.archived) {
      if (isCurrent) {
        const anyDays = v.sessions.some((x) => x.weekdays?.length);
        // (0.42.0) lo stato è una riga (non una scheda con titolo e testo) e il blocco una riga normale con il suo valore
        out.push(list(
          cell({ icon: 'spunta', tint: 't-gym', title: 'Scheda attuale', sub: anyDays ? (open ? `In calendario dal ${formatDate(open.start)}` : 'Le sedute compaiono nel calendario nei giorni scelti') : 'Scegli i giorni delle sedute (Modifica) per vederle nel calendario e misurare la costanza', chevron: false }),
          rigaBlocco(ctx, prog),
          cell({ icon: 'riavvia', tint: 't-gray', title: 'Nuovo blocco', sub: 'Riparti con questa scheda cambiando poco', onClick: () => apriNuovoBlocco(ctx, prog.id) })));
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
    for (const s of v.sessions) {
      const d = s.exercises.length ? durataSeduta(s, exMap, { recuperoPredefinito: settings.restDefaultSec }) : null;
      const recenti = seduteRegistrate.filter((w) => w.status === 'completata' && w.source?.versionId === v.id && w.source?.sessionId === s.id && w.durationMin > 0 && !w.adattamento).slice(0, 3);
      const dettagliDurata = d ? list(
        cell({ title: 'Riscaldamento', value: `${d.riscaldamentoMin} min` }),
        ...d.blocchi.map((b) => cell({ title: b.nomi.join(' + '), value: b.secondi < 60 ? `${Math.round(b.secondi)} s` : `≈ ${Math.round(b.secondi / 60)} min` })),
        d.cambiMin ? cell({ title: 'Cambi di esercizio', value: `≈ ${d.cambiMin} min` }) : null,
        recenti.length ? cell({ title: 'Durate registrate di recente', value: recenti.map((w) => w.durationMin).join(' · ') + ' min' }) : null) : null;
      out.push(h('section', { class: 'sec' },
        h('div', { class: 'sec-head' }, h('h2', null, s.name),
          // (0.42.0) un comando di testo con ▶: il pulsante pieno pesava come il titolo della seduta
          !prog.archived ? h('button', { class: 'btn sm plain inizia-seduta', 'aria-label': `Inizia ${s.name}`, onClick: () => avviaSedutaScheda(ctx, prog.id, v.id, s.id) }, icon('play'), 'Inizia') : null),
        h('div', { class: 'row between gg-riga' }, giorniPallini(s.weekdays || []),
          d ? h('span', { class: 'foot num' }, `≈ ${d.minuti} min`, minutiDisponibili && d.secondi > minutiDisponibili * 60 ? ` · oltre i ${minutiDisponibili}` : '', info('Durata stimata', dettagliDurata, NOTA_DURATA)) : null),
        list(...(s.exercises.length ? s.exercises.map((pe, i) => {
          const ex = exMap.get(pe.exerciseId);
          // (0.42.0) superset come A1/A2 (B1/B2…) con una parentesi a sinistra, al posto di «superset con l'esercizio prima»
          const ss = etichetteSuperset(s.exercises)[i];
          return cell({ icon: CAT_ICON[ex?.categoria] || 'schede', tint: 't-gym', title: ex?.name || pe.exerciseId, sub: [ss?.etichetta, describePlan({ ...pe, abbinato: false }, ex?.measure), pe.intent].filter(Boolean).join(' · '), cls: ss ? `ss ss-${ss.posto}` : '', onClick: () => ex && showExercise(ex) });
        }) : [cell({ title: 'Nessun esercizio' })]))));
    }
    // com'è andata e progressione stanno subito sotto le sedute: sono le due domande che si fanno guardando la scheda
    const guarda = [
      haSedute ? cell({ icon: 'tendenza', tint: 't-gym', title: 'Com\'è andata', sub: 'Sedute, volume, carichi, test e recupero di questa scheda', href: `#/schede/${prog.id}/resoconto` }) : null,
      !prog.archived ? cell({ icon: 'tendenza', tint: 't-gym', title: 'Rivedi la progressione', sub: 'Che cosa dicono le sedute svolte, esercizio per esercizio', href: `#/schede/${prog.id}/progressione` }) : null,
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
      out.push(section('Versioni', {}, list(...[...prog.versions].reverse().map((ver) => cell({ title: `Versione ${ver.number}${ver.id === v.id ? ' · attiva' : ''}`, sub: `${formatDate(ver.createdAt.slice(0, 10))} · ${ver.sessions.length} sedute · ${ORIGINI[ver.origin] || ver.origin}${ver.changeLog?.length ? ` · ${ver.changeLog.length === 1 ? '1 variazione motivata' : `${ver.changeLog.length} variazioni motivate`}` : ''}`, onClick: ver.changeLog?.length ? () => mostraVariazioni(ver, exMap) : undefined, chevron: !!ver.changeLog?.length }))),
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
  const misureEditor = { oggi: dateStr(), gare: gareVicine(await repo.listEvents(), dateStr()) };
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
        return h('div', { class: 'cell pr-2', 'data-flip': `e-${pe.id}` },
          h('button', { class: 'grow', style: 'background:none;border:0;text-align:left;color:inherit;padding:var(--sp-1) 0;min-height:44px', 'aria-label': `Modifica ${ex?.name}`, onClick: () => editPrescription(pe, ex, draw) },
            h('div', { class: 't' }, ex?.name || pe.exerciseId), h('div', { class: 's num' }, describePlan(pe, ex?.measure))),
          icon('avanti', 'chev'));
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
  function supersetCampo(pe) {
    const sess = draft.sessions.find((x) => x.exercises.includes(pe));
    const i = sess ? sess.exercises.indexOf(pe) : -1;
    if (i < 0) return null;
    const prev = sess.exercises[i - 1];
    const exPrev = prev && exMap.get(prev.exerciseId);
    if (!prev) return h('p', { class: 'foot', style: 'margin:var(--sp-2) 0' }, 'Superset: si può abbinare a un esercizio che lo precede nella seduta.');
    const c = prev.abbinato ? { ok: false, motivo: 'Un superset è di due esercizi: quello sopra è già in coppia con il suo precedente.' } : compatibili(exPrev, prev, exMap.get(pe.exerciseId), pe);
    if (!c.ok && !pe.abbinato) return h('p', { class: 'foot', style: 'margin:var(--sp-2) 0' }, `Superset con ${exPrev?.name || 'l\'esercizio sopra'}: non consigliato. ${c.motivo}`);
    return h('div', { style: 'margin:var(--sp-2) 0' },
      h('div', { class: 'row between' }, h('span', null, `Superset con ${exPrev?.name || 'l\'esercizio sopra'}`), switchEl(!!pe.abbinato, (v) => { if (v) pe.abbinato = true; else delete pe.abbinato; touch(); }, 'Superset con l\'esercizio sopra')),
      h('p', { class: 'foot', style: 'margin:var(--sp-1) 0 0' }, c.ok ? 'Le serie si alternano: una dell\'uno, una dell\'altro, e un solo recupero a fine giro (il più lungo dei due). Il recupero scelto qui conta per il giro.' : `Non più valido: ${c.motivo} Verrà sciolto.`));
  }

  // «Perché questi numeri»: le ragioni della proposta, con la provenienza di ciascuna, e gli avvisi
  function perchePrescrizione(c) {
    return h('details', { class: 'chart-data' },
      h('summary', null, `Perché questi numeri (${c.affidabilita === 'documento' ? 'base dai documenti' : 'base orientativa'})`),
      h('ul', { class: 'foot', style: 'margin:var(--sp-2) 0 0;padding-left:var(--sp-4)' }, c.motivi.map((m) => h('li', null, `${m.testo} `, h('span', { class: 'fs-cap' }, `[${m.fonte}]`)))),
      c.avvisi.length ? h('div', { class: 'notice warn mt-2' }, icon('attenzione'), h('div', null, c.avvisi.map((a) => a.testo).join(' '))) : null,
      h('p', { class: 'foot mt-2' }, 'È una proposta di partenza: cambia pure i valori.'));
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

  function editPrescription(pe, ex, redraw) {
    const time = ex?.measure === 'time' || ex?.measure === 'kg_time';
    openSheet((close) => {
      // riga di riepilogo: si legge subito che cosa prevede la prescrizione, anche con le serie differenziate
      const riepilogo = h('p', { class: 'foot riepilogo-serie', style: 'margin:var(--sp-1) 0 0' });
      const aggiorna = () => { riepilogo.textContent = describePlan({ ...pe, abbinato: false }, ex?.measure); riepilogo.hidden = !(pe.leggere || pe.ultimaLibera); };
      const numero = (e) => { const testo = e.target.value.trim(); return testo ? Number(testo) : null; };
      const num = (label, key) => h('label', { class: 'field grow' }, h('span', null, label), h('input', { type: 'text', inputmode: 'numeric', value: pe[key] ?? '', onInput: (e) => { pe[key] = numero(e); touch(); aggiorna(); } }));
      const leggeraBox = h('div');
      const numLeggero = (label, key) => h('label', { class: 'field grow' }, h('span', null, label), h('input', { type: 'text', inputmode: 'numeric', value: pe.leggere?.[key] ?? '', onInput: (e) => { pe.leggere = { ...pe.leggere, [key]: numero(e) }; touch(); aggiorna(); } }));
      // le ultime serie, più leggere (solo con un carico da ridurre): per esempio 1 × 3 pesante e poi 3 × 5 al 90%
      const disegnaLeggere = () => replace(leggeraBox, pe.leggere ? [
        h('div', { class: 'row tre' }, numLeggero('Leggere', 'sets'), numLeggero('Rip. min', 'repsMin'), numLeggero('Rip. max', 'repsMax')),
        h('div', { class: 'row' }, numLeggero('Carico %', 'pct'), h('div', { class: 'grow' })),
        h('p', { class: 'foot', style: 'margin:0 0 var(--sp-2)' }, 'Le serie leggere sono le ultime, comprese in «Serie», al «Carico %» di quelle pesanti. La progressione guarda solo le pesanti.'),
      ] : []);
      const serieDiverseCampi = ammetteLibera(ex?.measure) ? h('div', { class: 'serie-diverse' },
        ammetteLeggere(ex?.measure) ? h('div', { class: 'row between', style: 'margin:var(--sp-2) 0 var(--sp-1)' }, h('span', null, 'Ultime serie più leggere'), switchEl(!!pe.leggere, (v) => {
          if (v) {
            if (!(pe.sets >= 2)) pe.sets = 4; // serve almeno una serie pesante e una leggera
            pe.leggere = { sets: Math.max(1, pe.sets - 1), repsMin: pe.repsMin, repsMax: pe.repsMax, pct: par('serie.leggeraPctProposta') };
          } else delete pe.leggere;
          touch(); ridisegnaCampi(); disegnaLeggere(); aggiorna();
        }, 'Ultime serie più leggere')) : null,
        leggeraBox,
        h('div', { class: 'row between', style: 'margin:var(--sp-2) 0 var(--sp-1)' }, h('span', null, 'Ultima serie libera'), switchEl(!!pe.ultimaLibera, (v) => { if (v) pe.ultimaLibera = true; else delete pe.ultimaLibera; touch(); aggiorna(); }, 'Ultima serie libera')),
        h('p', { class: 'foot', style: 'margin:0' }, 'Libera: quante ripetizioni riesci con buona tecnica.'),
        riepilogo) : null;
      // con le serie leggere «Serie» cambia anche quando si accende l'interruttore: i tre campi si ridisegnano da pe
      const campiSerie = h('div', { class: 'row tre' });
      // con un ritmo (contrazioni ripetute) la durata della serie si calcola: si scrivono contrazioni, secondi e pausa
      const numRitmo = (label, key) => h('label', { class: 'field grow' }, h('span', null, label), h('input', { type: 'text', inputmode: 'numeric', value: pe.tenuta.ritmo[key] ?? '', onInput: (e) => {
        pe.tenuta = { ...pe.tenuta, ritmo: { ...pe.tenuta.ritmo, [key]: numero(e) } };
        const r = ritmoDi(pe);
        if (r) pe.durationMin = pe.durationMax = durataRitmo(r);
        touch(); aggiorna();
      } }));
      function ridisegnaCampi() {
        if (pe.tenuta?.ritmo) {
          campiSerie.className = '';
          replace(campiSerie, h('div', { class: 'row' }, num('Serie', 'sets'), numRitmo('Contrazioni', 'n')), h('div', { class: 'row' }, numRitmo('Forti (s)', 'su'), numRitmo('Pausa (s)', 'giu')));
          return;
        }
        campiSerie.className = 'row tre';
        replace(campiSerie, num('Serie', 'sets'), time ? num('Min (s)', 'durationMin') : num('Rip. min', 'repsMin'), time ? num('Max (s)', 'durationMax') : num('Rip. max', 'repsMax'));
      }
      ridisegnaCampi(); disegnaLeggere(); aggiorna();
      // tenute: lo scopo propone la dose, la posizione si scrive perché i progressi si confrontano solo a parità di posizione
      const scopi = scopiPer(ex);
      const tenutaBox = h('div');
      const disegnaTenuta = () => replace(tenutaBox, scopi.length ? [
        h('div', { class: 'flabel mt-3' }, 'Scopo della tenuta'),
        h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Scopo della tenuta' }, scopi.map((k) => h('button', { class: 'chip', 'aria-pressed': String(pe.tenuta?.scopo === k.id), onClick: () => {
          if (pe.tenuta?.scopo === k.id) delete pe.tenuta; // un secondo tocco toglie lo scopo, la dose resta
          else applicaScopo(pe, k.id);
          touch(); ridisegnaCampi(); ridisegnaSforzo(); disegnaTenuta(); aggiorna();
        } }, k.label))),
        pe.tenuta ? [h('p', { class: 'foot' }, `${scopi.find((k) => k.id === pe.tenuta.scopo)?.nota || ''} Dose ${scopi.find((k) => k.id === pe.tenuta.scopo)?.fonte === 'documento' ? 'orientativa, dalle revisioni' : 'orientativa, scelta dell\'app'}.`),
          h('label', { class: 'field mt-2' }, h('span', null, 'Posizione'), h('select', { 'aria-label': 'Posizione della tenuta', onChange: (e) => { const { posizione, ...resto } = pe.tenuta; pe.tenuta = { ...resto, ...(e.target.value ? { posizione: e.target.value } : {}) }; touch(); aggiorna(); } },
            h('option', { value: '' }, 'Non indicata'), scopi[0].posizioni.map((x) => h('option', { value: x, selected: pe.tenuta.posizione === x }, x)))),
          h('p', { class: 'foot' }, 'I progressi si confrontano solo a parità di posizione.')] : null].flat().filter(Boolean) : []);
      const txt = (label, key, ph = '', area = false) => h('label', { class: 'field' }, h('span', null, label), h(area ? 'textarea' : 'input', { type: 'text', value: pe[key] || '', placeholder: ph, onInput: (e) => { pe[key] = e.target.value; touch(); } }, area ? pe[key] || '' : null));
      pe.alternatives ||= [];
      const alts = h('div', { class: 'tags' });
      const drawAlts = () => replace(alts, ...pe.alternatives.map((a, i) => h('button', { class: 'chip', onClick: () => { pe.alternatives.splice(i, 1); touch(); drawAlts(); }, 'aria-label': `Togli alternativa ${exMap.get(a)?.name}` }, exMap.get(a)?.name || a, icon('chiudi'))));
      drawAlts();
      const rpeSel = h('select', { 'aria-label': 'RPE obiettivo', onChange: (e) => { pe.rpe = e.target.value ? Number(e.target.value) : null; touch(); } }, h('option', { value: '' }, 'Nessuno'), [6, 7, 8, 9, 10].map((v) => h('option', { value: String(v), selected: pe.rpe === v }, String(v))));
      const campiSforzo = h('div', { class: 'row' });
      function ridisegnaSforzo() { rpeSel.value = pe.rpe ?? ''; replace(campiSforzo, h('label', { class: 'field grow' }, h('span', null, 'RPE obiettivo'), rpeSel), num('Recupero (s)', 'restSec')); }
      ridisegnaSforzo(); disegnaTenuta();
      const done = () => {
        const errore = errorePrescrizione(pe, ex);
        if (errore) { toast(errore); return; }
        close(); redraw();
      };
      // posto dell'esercizio nella seduta: spostarlo o toglierlo si fa da qui (nella riga resta solo il testo)
      const sess = draft.sessions.find((x) => x.exercises.includes(pe));
      const ei = sess ? sess.exercises.indexOf(pe) : -1;
      const compilati = ['intent', 'loadCriterion', 'progression', 'rationale', 'note'].filter((k) => (pe[k] || '').trim()).length + (pe.ruolo ? 1 : 0);
      const dettagli = h('details', { class: 'chart-data mt-3', },
        h('summary', null, `Dettagli (facoltativi)${compilati ? ` · ${compilati} ${compilati === 1 ? 'compilato' : 'compilati'}` : ''}`),
        h('label', { class: 'field mt-2' }, h('span', null, 'Ruolo nella scheda'), h('select', { 'aria-label': 'Ruolo nella scheda', onChange: (e) => { if (e.target.value) pe.ruolo = e.target.value; else delete pe.ruolo; touch(); } },
          h('option', { value: '' }, `Come nel catalogo (${RUOLI[ruoloDi(ex)]})`), Object.entries(RUOLI).map(([k, v]) => h('option', { value: k, selected: pe.ruolo === k }, v)))),
        h('p', { class: 'foot', style: 'margin:0 0 var(--sp-2)' }, `${RUOLI_CONTINUI.includes(pe.ruolo || ruoloDi(ex)) ? 'Principale, di potenza e di prevenzione restano stabili tra le versioni: si cambiano solo con un motivo.' : 'Complementare o di mobilità: può variare più liberamente.'}`),
        txt('Intento / esecuzione', 'intent', 'Per esempio: concentrica esplosiva'),
        txt('Come scegliere il carico', 'loadCriterion', 'Per esempio: 2–3 ripetizioni in riserva'),
        txt('Progressione', 'progression', 'Quando e come aumentare o ridurre', true),
        txt('Perché questo esercizio', 'rationale', 'Capacità allenata'),
        txt('Note tecniche', 'note', '', true));
      return h('div', null, sheetBar(ex?.name || 'Esercizio', { onDone: done }),
        // due righe: serie e ripetizioni (o durata); sforzo e recupero
        campiSerie,
        campiSforzo,
        tenutaBox,
        serieDiverseCampi,
        ex?.laterality === 'unilaterale' ? h('div', { style: 'margin:var(--sp-2) 0 var(--sp-1)' }, h('div', { class: 'row between' }, h('span', null, 'Serie per lato'), switchEl(!!pe.perLato, (v) => { pe.perLato = v; touch(); }, 'Serie per lato')),
          h('p', { class: 'foot', style: 'margin:var(--sp-1) 0 0' }, 'Acceso: 3 serie sono 3 per gamba (6 righe in seduta, Dx e Sx a turno). Spento: le serie sono righe totali, come nelle schede precedenti.')) : null,
        supersetCampo(pe),
        perche.has(pe.id) ? perchePrescrizione(perche.get(pe.id)) : null,
        h('div', { class: 'flabel mt-3' }, 'Alternative'), alts,
        h('button', { class: 'btn sm plain pl-1 mt-1', onClick: async () => {
          const a = await pickExercise(repo, { title: 'Aggiungi alternativa', prefer: preferitiPerSostituzione(ex, [...exMap.values()]), exclude: [pe.exerciseId, ...pe.alternatives] });
          if (a) { exMap.set(a.id, a); pe.alternatives.push(a.id); touch(); drawAlts(); }
        } }, icon('piu'), 'Aggiungi alternativa'),
        dettagli,
        sess ? h('div', { class: 'list mt-4' },
          h('button', { class: 'cell', 'aria-label': 'Sposta su', disabled: ei === 0, onClick: () => { close(); move(sess.exercises, ei, -1); } }, icon('su', ''), h('span', { class: 't grow' }, 'Sposta su')),
          h('button', { class: 'cell', 'aria-label': 'Sposta giù', disabled: ei === sess.exercises.length - 1, onClick: () => { close(); move(sess.exercises, ei, 1); } }, icon('giu', ''), h('span', { class: 't grow' }, 'Sposta giù')),
          h('button', { class: 'cell danger', 'aria-label': `Togli ${ex?.name}`, onClick: () => {
            close();
            const [tolto] = sess.exercises.splice(ei, 1); touch(); redraw();
            undoToast(`${ex?.name || 'Esercizio'} tolto`, () => { sess.exercises.splice(Math.min(ei, sess.exercises.length), 0, tolto); touch(); redraw(); });
          } }, icon('chiudi', ''), h('span', { class: 't grow' }, 'Togli dalla seduta'))) : null);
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
    openSheet((close) => h('div', null, sheetBar('Controlli sulla scheda', { onDone: close, doneLabel: 'Chiudi' }),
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
    existing ? groupF('Se la versione attuale è già stata usata in una seduta, salvando nasce una nuova versione: le sedute passate non cambiano.') : null,
    guidata ? h('div', { class: 'notice info mt-2' }, icon('info'), h('div', null, h('b', null, 'Bozza dalla creazione guidata. '), 'Non è ancora salvata: cambia esercizi, serie e giorni come vuoi, poi tocca «Salva». Sotto ogni esercizio, «Perché questi numeri» spiega la proposta.')) : null,
    statoControlli,
    sessionsBox);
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
    h('p', { class: 'muted mb-3' }, 'Incolla il testo di una scheda nel formato dell\'app. Viene controllato prima di essere importato e non sostituisce mai le schede esistenti.'),
    ta,
    h('div', { class: 'row mt-3' },
      h('button', { class: 'btn primary grow', onClick: check }, 'Controlla'),
      h('button', { class: 'btn gray grow', onClick: () => { ta.value = JSON.stringify(ESEMPIO, null, 2); check(); } }, 'Mostra esempio')),
    out);
}
