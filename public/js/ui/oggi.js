// «Oggi»: cosa fare oggi (seduta prevista o prossima della scheda), la settimana in una riga, il diario del recupero e i suggerimenti.
// I prossimi giorni stanno nel Calendario («In arrivo»).
import { chooseAction, h, icon, badge, empty, page, section, list, cell, navButton, notice, cardHead, tile, toast } from './kit.js';
import { formatDate, dateStr, daysBetween, addDays, weekStart, capitalize, GIORNI_NOMI, isoWeekday } from '../core/dates.js';
import { nextSessionIndex, describePlan } from '../core/programs.js';
import { nextPlanned, sedutaPrevista } from '../core/pianificazione.js';
import { eventTitle, TIPI_EVENTO, isActive } from '../core/eventi.js';
import { buildSuggestions, propostaScheda } from '../core/suggerimenti.js';
import { contestoScheda } from '../core/contestoDecisione.js';
import { isProfileEmpty } from '../core/profile.js';
import { isCounted } from '../core/calc.js';
import { conteggioSeduta } from '../core/lati.js';
import { anteprimaObiettivi, startFromProgram, startFree } from '../data/sessione.js';
import { tenutaScheda } from '../core/tenuteProposte.js';
import { durataSeduta } from '../core/durata.js';
import { settimaneDavanti } from './orizzonte.js';
import { rigaSettimana } from './settimana.js';
import { strisciaSettimana } from './calendario.js';
import { loadData, planFor, dayAgenda, scheduleSet, openOccurrence, startAt, menuOccorrenza, menuAggiungi, menuCampo, campoDelGiorno, runSuggestionAction } from './azioni.js';
import { variantiDiOggi, testoObiettivo } from './sedutaPrevista.js';
import { conControlloSeduta } from './comuni.js';
import { recoveryToday } from './recupero.js';
import { pianoRegistrazione } from '../core/garmin.js';
import { GRUPPI } from '../core/catalog.js';
import { p } from '../core/parametri.js';
import { statoBlocco, dataChiusura } from '../core/blocco.js';
import { cardFineBlocco, cardSchedaConclusa, avvisoChiusura } from './blocco.js';
import { suggerimentiSalute } from './salute.js';
import { ricorda } from './memoria.js';
import { nonProporre } from '../core/memoria.js';
import { miniMappa } from './mappaMuscoli.js';
import { volumeFrazionario } from '../core/muscoli.js';
import { anello } from './anelli.js';

export { installata as isInstalled } from './piattaforma.js';
import { installata as isInstalled } from './piattaforma.js';

export async function backupNotices(ctx, hasData) {
  const { app, repo } = ctx;
  const out = [];
  if (app.warn) out.push(notice('danger', app.warn));
  if (hasData) {
    const s = await repo.getSettings();
    const days = s.lastBackupAt ? daysBetween(s.lastBackupAt.slice(0, 10), dateStr()) : null;
    if (days === null || days >= s.backupReminderDays) {
      out.push(h('a', { class: 'notice warn', href: '#/profilo/backup' }, icon('archivio'),
        h('div', { class: 'grow' }, days === null ? 'Non hai ancora fatto un backup: i dati sono solo su questo telefono. ' : `Ultimo backup ${days} giorni fa. `, h('b', { style: 'color:var(--label)' }, 'Esporta ora'))));
    }
    if (!isInstalled() && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      out.push(notice('info', 'Su iPhone aggiungi l\'app alla schermata Home (Condividi → Aggiungi a Home): così Safari non cancella i dati.'));
    }
  }
  return out;
}

// Riga di agenda (seduta prevista, seduta libera o attività) riutilizzata anche dal calendario.
// Il nome della scheda si scrive solo se non è quella attuale: altrimenti ripeterebbe la stessa parola su ogni riga.
export function agendaCell(ctx, item, { showDate = false } = {}) {
  if (item.kind === 'campo') {
    const passato = item.date < dateStr();
    return cell({ icon: 'disco', tint: 't-ultimate', title: 'Allenamento di Ultimate', sub: [showDate ? formatDate(item.date, { weekday: true }) : null, 'previsto'].filter(Boolean).join(' · '),
      onClick: () => menuCampo(ctx, item.date), right: passato ? badge('non_registrata', 'Da registrare') : null });
  }
  if (item.kind === 'event') {
    const e = item.e;
    const t = TIPI_EVENTO[e.type];
    const multi = e.endDate && e.endDate !== e.date;
    const sub = [showDate ? formatDate(e.date, { weekday: true }) : null, multi ? `fino al ${formatDate(e.endDate)}` : null, e.time || null, e.location || null, e.gamesPlanned ? `${e.gamesPlanned} partite previste` : null].filter(Boolean).join(' · ');
    return cell({ icon: t.icona, tint: `t-${e.type}`, title: eventTitle(e), sub: sub || (e.title ? t.label : null), href: `#/attivita/${e.id}`, right: showDate && e.status === 'programmato' && e.date >= dateStr() ? null : badge(e.status === 'programmato' && e.date < dateStr() ? 'non_registrata' : e.status, e.status === 'programmato' && e.date < dateStr() ? 'Da registrare' : null) });
  }
  if (item.kind === 'workout') {
    const w = item.w;
    const s = { sets: conteggioSeduta(w).fatte }; // serie come in seduta: Dx + Sx sono una serie
    return cell({ icon: 'schede', tint: 't-gym', title: w.name, sub: [showDate ? formatDate(w.date) : null, isCounted(w) ? `${s.sets} serie` : w.status === 'spostata' ? `spostata al ${formatDate(w.movedTo)}` : null, w.source ? 'fuori programma' : null].filter(Boolean).join(' · ') || 'Palestra', href: `#/seduta/${w.id}`, right: badge(w.status) });
  }
  const o = item.occ;
  const sub = [showDate ? formatDate(o.date, { weekday: true }) : null, o.schedaAttuale ? null : o.programName, o.movedFrom ? `spostata dal ${formatDate(o.movedFrom)}` : null, o.doneOn ? `svolta il ${formatDate(o.doneOn)}` : null, o.status === 'spostata' ? `al ${formatDate(o.movedTo)}` : null, o.reason || null].filter(Boolean).join(' · ');
  return cell({ icon: 'schede', tint: 't-gym', title: o.sessionName, sub, onClick: () => menuOccorrenza(ctx, o), right: showDate && o.status === 'programmata' ? null : badge(o.status) });
}

function hintCard(ctx, s) {
  // (0.58.0) compatto: titolo, due righe di testo e le azioni; «Perché?» apre il testo intero, il motivo e l'incertezza
  const why = h('p', { class: 'why', hidden: true }, s.why, h('br'), `Incertezza: ${s.uncertainty}.`);
  const testo = h('p', { class: 'testo breve' }, s.text);
  const attenzione = s.level === 'attenzione';
  return h('div', { class: 'card hint', role: 'note', 'aria-label': attenzione ? 'Da valutare' : 'Suggerimento' },
    tile(attenzione ? 'attenzione' : 'lampadina', attenzione ? 't-torneo' : 't-ultimate'),
    h('div', { class: 'grow' }, h('h3', null, s.title), testo, why,
      h('div', { class: 'acts' },
        s.actions.map((a) => h('button', { class: 'btn sm gray', onClick: () => runSuggestionAction(ctx, a) }, a.label)),
        h('button', { class: 'btn sm plain', 'aria-expanded': 'false', onClick: (ev) => {
          why.hidden = !why.hidden; testo.classList.toggle('breve', why.hidden);
          ev.currentTarget.setAttribute('aria-expanded', String(!why.hidden));
        } }, 'Perché?'))),
    h('button', { class: 'iconbtn ghost neutro sm x', 'aria-label': 'Chiudi il suggerimento', onClick: async () => { await ctx.repo.dismissHint(s.id); ctx.render(); if (s.rifiuto) ricorda(ctx, { rifiutate: [s.rifiuto] }); } }, icon('chiudi')));
}


// Cosa fare oggi, in una riga e un gesto: la seduta prevista (con «Inizia»), ciò che è già stato fatto, oppure il giorno libero.
// Di che cosa parla la seduta, in poche parole: i gruppi muscolari principali (non l'elenco troncato dei primi tre esercizi).
function scopoSeduta(exs, exMap) {
  const gruppi = [...new Set(exs.map((pe) => exMap.get(pe.exerciseId)).filter((e) => e && !['mobilita', 'prevenzione'].includes(e.categoria)).map((e) => GRUPPI[e.gruppo] || null).filter(Boolean))];
  return gruppi.slice(0, 3).join(', ');
}

// Gli esercizi principali della seduta con il loro obiettivo (la stessa regola che poi si vede in seduta) e quanti ne restano.
async function righeObiettivo(ctx, { programId, versionId, sessionId, settimana = null }, totale) {
  const righe = await anteprimaObiettivi(ctx.repo, { programId, versionId, sessionId, settimana }).catch(() => []);
  return { altri: righe.length ? Math.max(0, totale - righe.length) : 0,
    righe: righe.length ? h('div', { class: 'stack mt-3 obiettivi-oggi' }, righe.map((x) => h('div', { class: 'row between gap-2' }, h('span', { class: 'grow' }, x.nome), h('span', { class: 'muted small num' }, testoObiettivo(x) || describePlan(x.plan, x.misura))))) : null };
}

// In testa alla card della seduta: nome grande, di che cosa parla, quanto dura e la figura dei muscoli che allena.
function testaSeduta(nome, exs, exMap, seduta, tempi) {
  const minuti = seduta && exs.length ? durataSeduta(seduta, exMap, tempi).minuti : null;
  const scopo = scopoSeduta(exs, exMap);
  return h('div', { class: 'testa-seduta' },
    h('div', { class: 'grow' }, h('h3', null, nome),
      scopo ? h('p', { class: 'muted mt-1' }, scopo) : null,
      exs.length ? h('p', { class: 'dati-seduta' }, h('span', null, icon('lista'), `${exs.length} ${exs.length === 1 ? 'esercizio' : 'esercizi'}`),
        minuti ? h('span', null, icon('orologio', '', { piena: true }), `≈\u00a0${minuti}\u00a0min`) : null) : null),
    seduta ? miniMappa(volumeFrazionario({ sessions: [seduta] }, exMap, { perSeduta: true }).muscoli) : null);
}

async function heroOggi(ctx, { today, plan, data, exMap, rotazione = null }) {
  const todays = plan.items.filter((o) => o.date === today && o.status !== 'spostata');
  const pending = todays.find((o) => ['programmata', 'non_registrata'].includes(o.status));
  const done = todays.filter((o) => ['completata', 'parziale'].includes(o.status));
  const shown = [];
  if (pending) {
    shown.push(pending.key);
    const seduta = sedutaPrevista(data.programs, pending);
    const exs = seduta?.exercises || [];
    const progDi = data.programs.find((q) => q.id === pending.programId);
    const blocco = progDi ? statoBlocco({ program: progDi, today }) : null;
    const { varianti, nota } = variantiDiOggi({ occ: pending, seduta, data, exMap, today });
    const { righe, altri } = await righeObiettivo(ctx, pending, exs.length);
    const apri = () => menuOccorrenza(ctx, pending);
    return { shown, node: h('div', { class: 'card hero evidenza' },
      cardHead('schede', 'Seduta di oggi', { tint: 't-gym', when: [pending.programName, blocco && !blocco.finito ? blocco.testo : null].filter(Boolean).join(' · ') }),
      testaSeduta(pending.sessionName, exs, exMap, seduta, data.tempi),
      righe,
      // gli altri esercizi si leggono con un tocco: il pannello è lo stesso di «⋯» e del Calendario
      altri ? h('button', { class: 'btn plain sm pl-0 altri-esercizi', onClick: apri }, `e altri ${altri}`, icon('avanti')) : null,
      nota ? h('p', { class: 'foot mt-2' }, nota) : null,
      h('div', { class: 'row mt-4' },
        // con una scelta da fare (serie ridotte, salti dimezzati) si passa dal pannello, che le mostra accanto agli esercizi
        h('button', { class: 'btn primary grow', style: 'min-height:54px', onClick: varianti.length ? apri : () => openOccurrence(ctx, pending) }, icon('play'), varianti.length ? 'Rivedi seduta' : 'Inizia la seduta'),
        h('button', { class: 'btn gray', style: 'min-height:54px', 'aria-label': 'Altre opzioni: esercizi, sposta o salta', onClick: apri }, icon('menu')))) };
  }
  const next = nextPlanned(plan.items, addDays(today, 1));
  const nextTxt = next ? `Prossima seduta: ${next.sessionName}, ${GIORNI_NOMI[isoWeekday(next.date) - 1]} ${formatDate(next.date)}.` : null;
  if (done.length) {
    shown.push(...done.map((o) => o.key));
    const sets = done.reduce((t, o) => { const w = data.workouts.find((x) => x.id === o.workoutId); return t + (w ? conteggioSeduta(w).fatte : 0); }, 0);
    return { shown, node: h('div', { class: 'card hero done evidenza' },
      cardHead('medaglia', 'Fatto per oggi', { tint: 't-gym' }),
      h('div', { class: 'testa-seduta' }, h('div', { class: 'grow' }, h('h3', null, done.map((o) => o.sessionName).join(' · ')),
        h('p', { class: 'muted mt-1' }, `${done.some((o) => o.status === 'parziale') ? 'Seduta parziale' : 'Seduta completata'}${sets ? ` · ${sets} serie` : ''}.`)),
        h('span', { class: 'fatto', 'aria-hidden': 'true' }, icon('spunta'))),
      nextTxt ? h('p', { class: 'foot mt-2' }, nextTxt) : null) };
  }
  if (todays.some((o) => o.status === 'saltata')) {
    shown.push(...todays.map((o) => o.key));
    return { shown, node: h('div', { class: 'card hero evidenza neutra' }, cardHead('salta', 'Seduta saltata', { tint: 't-gray' }), h('h3', null, todays[0].sessionName), nextTxt ? h('p', { class: 'foot mt-2' }, nextTxt) : null) };
  }
  // senza giorni previsti la seduta da fare oggi segue la rotazione della scheda attuale: è la card in cima, con «Inizia»
  if (rotazione) return { shown, node: rotazione };
  if (data.programs.some((p) => p.isCurrent && !p.archived)) {
    // la prossima seduta è vicina: si può anticiparla a oggi (resta «prevista» per il giorno scelto; mai recuperata da sola)
    const vicina = next && daysBetween(today, next.date) <= p('pianificazione.anticipoMaxGiorni') && ['programmata', 'non_registrata'].includes(next.status);
    const giorniAlla = next ? daysBetween(today, next.date) : null;
    const quando = giorniAlla === 1 ? 'Domani' : next ? GIORNI_NOMI[isoWeekday(next.date) - 1] : '';
    return { shown, node: h('div', { class: 'card hero evidenza riposo' },
      cardHead('luna', campoDelGiorno(data, today) ? 'Oggi niente palestra' : 'Oggi riposo', { tint: 't-riposo' }),
      next ? h('button', { class: 'btn plain pl-0 altri-esercizi', onClick: () => menuOccorrenza(ctx, next) }, `${quando}: ${next.sessionName}`, icon('avanti')) : null,
      vicina ? h('div', { class: 'row mt-3' }, h('button', { class: 'btn gray grow', onClick: () => startAt(ctx, next, today) }, icon('play'), `Anticipa «${next.sessionName}»`)) : null,
      h('p', { class: 'foot mt-2' }, 'Per registrare una seduta libera o un\'attività usa il «+» in alto.')) };
  }
  return { shown, node: null };
}

// Gare e prove dei prossimi 45 giorni: il prossimo impegno sportivo si vede subito, con i giorni che mancano.
function inArrivo(data, today) {
  return data.events.filter((e) => isActive(e) && e.status === 'programmato' && ['torneo', 'partita', 'test'].includes(e.type) && e.date > today && e.date <= addDays(today, 45))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
}

// «In arrivo»: i prossimi 14 giorni (sedute previste, attività, gare) e, oltre, le gare e le prove dei 45 giorni. Sta nel Calendario,
// sotto il mese: Oggi mostra solo ciò che riguarda oggi e la settimana.
export function sezioneInArrivo(ctx, data, today, { massimo = 4 } = {}) {
  const fine = addDays(today, 14);
  const plan = planFor(data, addDays(today, 1), fine, today);
  const righe = [];
  for (let i = 1; i <= 14; i++) {
    const d = addDays(today, i);
    // gli allenamenti di campo ricorrenti si vedono nel calendario: qui coprirebbero tornei e partite
    for (const it of dayAgenda(data, plan, d)) if (it.kind !== 'campo' && !(it.kind === 'plan' && it.occ.status === 'spostata')) righe.push({ d, cella: agendaCell(ctx, it, { showDate: true }) });
  }
  for (const e of inArrivo(data, today)) {
    if (e.date <= fine) continue; // nei 14 giorni sono già nell'agenda
    const n = daysBetween(today, e.date);
    righe.push({ d: e.date, cella: cell({ icon: TIPI_EVENTO[e.type].icona, tint: `t-${e.type}`, title: eventTitle(e), sub: `${formatDate(e.date, { weekday: true })}${e.endDate && e.endDate !== e.date ? ` – ${formatDate(e.endDate)}` : ''}`, value: n === 1 ? 'domani' : `tra ${n} giorni`, href: `#/attivita/${e.id}` }) });
  }
  const attuale = data.programs.find((p) => p.isCurrent && !p.archived);
  const chiusura = attuale ? dataChiusura(attuale) : null;
  if (chiusura && chiusura > today && chiusura <= fine) righe.push({ d: chiusura, cella: cell({ icon: 'schede', tint: 't-gray', title: 'Ultimo giorno della scheda', sub: `${formatDate(chiusura, { weekday: true })} · ${attuale.name}`, href: `#/schede/${attuale.id}` }) });
  if (!righe.length) return null;
  righe.sort((x, y) => x.d.localeCompare(y.d));
  return section('In arrivo', {}, list(...righe.slice(0, massimo).map((r) => r.cella)));
}

export async function view(ctx) {
  const { repo, go } = ctx;
  const today = dateStr();
  const data = await loadData(repo);
  const [programs, exercises, profile] = await Promise.all([repo.listPrograms(), repo.listExercises({ withArchived: true }), repo.getProfile()]);
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const ws = weekStart(today);
  const we = addDays(ws, 6);
  const plan = planFor(data, addDays(today, -21), addDays(today, 14), today);
  const inCorso = data.workouts.filter((w) => w.status === 'in_corso');
  const running = inCorso[0] || null;
  const hasData = data.workouts.length + programs.length + data.events.length > 0;

  const root = page({ title: 'Oggi', eyebrow: capitalize(formatDate(today, { weekday: true })), actions: [navButton('piu', { onClick: () => menuAggiungi(ctx, today), label: 'Aggiungi: seduta o attività' })] });
  // Gli avvisi (backup, installazione) non devono spingere in basso la seduta prevista: vanno dopo la settimana.
  // Fa eccezione l'errore di archivio non disponibile, che resta in cima perché dice che i dati non si conservano.
  const avvisi = await backupNotices(ctx, hasData);
  const avvisiInCima = avvisi.filter((n) => n.classList.contains('danger'));
  const avvisiPoi = avvisi.filter((n) => !n.classList.contains('danger'));
  avvisiInCima.forEach((n) => root.append(n));

  if (!hasData) {
    root.append(empty('oggi', 'Benvenuto', 'Parti dalla scheda: in pochi passi l\'app te ne prepara una in base a obiettivo, giorni e tempo che hai. Puoi anche scriverla a mano o registrare subito una seduta libera.',
      h('a', { class: 'btn primary block', href: '#/schede/guidata' }, icon('piu'), 'Crea la tua scheda'),
      h('a', { class: 'btn gray block', href: '#/schede/nuova' }, 'Scrivila a mano'),
      // (0.42.0) le altre strade in un elenco di righe riconoscibili, invece di tre scritte sparse
      list(
        cell({ icon: 'play', tint: 't-gray', title: 'Registra una seduta libera', onClick: async () => { const w = await startFree(repo); go(`#/seduta/${w.id}`); } }),
        cell({ icon: 'carica', tint: 't-gray', title: 'Importa una scheda', href: '#/schede/importa' }),
        cell({ icon: 'ripristina', tint: 't-gray', title: 'Ripristina da backup', href: '#/profilo/backup' }))));
    return root;
  }

  for (const r of inCorso) {
    const sum = conteggioSeduta(r);
    root.append(h('a', { class: 'card tap mb-3 evidenza', href: `#/seduta/${r.id}` },
      h('div', { class: 'card-h t-gym' }, icon('schede', '', { piena: true }), h('span', null, 'Seduta in corso'), h('span', { class: 'when' }, formatDate(r.date))),
      h('div', { class: 'testa-seduta' }, h('div', { class: 'grow' }, h('h3', null, r.name),
      inCorso.length > 1 ? h('p', { class: 'foot' }, [r.source?.programName, r.startedAt ? new Date(r.startedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : null].filter(Boolean).join(' · ')) : null,
      h('p', { class: 'muted mt-1' }, `${sum.fatte} serie svolte${sum.previste ? ` su ${sum.previste}` : ''}`)),
      sum.previste ? h('span', { class: 'anello-num t-gym' }, anello(sum.fatte / sum.previste), h('b', { class: 'num' }, `${Math.round((sum.fatte / sum.previste) * 100)}%`)) : null),
      h('div', { class: 'btn primary block mt-4' }, icon('play'), 'Riprendi')));
  }

  // ---- cosa fare oggi
  // senza giorni previsti: la prossima seduta segue la rotazione della scheda attuale (card in cima, non una seconda card più sotto)
  let rotazione = null;
  const current = programs.find((p) => p.isCurrent) || null;
  if (current && !running && !plan.items.some((o) => o.programId === current.id)) {
    const prog = await repo.getProgram(current.id);
    const v = prog.active;
    const nx = v.sessions[nextSessionIndex(v, data.workouts, prog.id)];
    if (nx) {
      const obiettivi = await righeObiettivo(ctx, { programId: prog.id, versionId: v.id, sessionId: nx.id }, nx.exercises.length);
      rotazione = h('div', { class: 'card hero evidenza' },
        cardHead('schede', 'Seduta di oggi', { tint: 't-gym', when: prog.name }),
        testaSeduta(nx.name, nx.exercises, exMap, nx, data.tempi),
        obiettivi.righe,
        obiettivi.altri ? h('a', { class: 'btn plain sm pl-0 altri-esercizi', href: `#/schede/${prog.id}?s=${nx.id}` }, `e altri ${obiettivi.altri}`, icon('avanti')) : null,
        h('button', { class: 'btn primary block mt-4', style: 'min-height:54px', onClick: () => conControlloSeduta(ctx, async () => { const w = await startFromProgram(repo, prog.id, v.id, nx.id); go(`#/seduta/${w.id}`); }) }, icon('play'), 'Inizia la seduta'));
    }
  }
  const heroInfo = running ? { shown: [], node: null } : await heroOggi(ctx, { today, plan, data, exMap, rotazione });
  if (heroInfo.node) root.append(heroInfo.node);
  // scheda chiusa alla data scelta e nessun'altra attuale (si può chiudere: non ricompare)
  if (!current && !running) {
    const ultima = programs.filter((p) => p.conclusa).sort((a, b) => b.conclusa.localeCompare(a.conclusa))[0];
    const c = ultima ? cardSchedaConclusa(ctx, ultima) : null;
    if (c && !(data.settings.dismissedHints || []).includes(c.id)) root.append(c.node);
  }
  const postoSuggerimento = h('div'); // un suggerimento solo, subito sotto la seduta (si riempie più avanti)
  root.append(postoSuggerimento);
  // fine del blocco della scheda attuale: com'è andata e come preparare la prossima (si chiude e non ricompare per lo stesso blocco)
  if (current && !running) {
    const stB = statoBlocco({ program: current, today });
    const avviso = avvisoChiusura(ctx, current, today);
    if (avviso) root.append(h('div', { class: 'mt-3' }, list(avviso)));
    if (stB?.finito && !dataChiusura(current)) {
      const fb = cardFineBlocco(ctx, current, stB);
      if (!(data.settings.dismissedHints || []).includes(fb.id)) root.append(fb.node);
    }
  }

  // ---- oggi
  // la seduta in corso ha già la sua card in cima: non si ripete nell'agenda
  const giaInCima = (it) => (it.kind === 'plan' && (heroInfo.shown.includes(it.occ.key) || inCorso.some((r) => it.occ.workoutId === r.id))) || (it.kind === 'workout' && inCorso.some((r) => it.w.id === r.id));
  const agenda = dayAgenda(data, plan, today).filter((it) => !giaInCima(it));
  const vuota = !agenda.length && (heroInfo.node || running); // resta solo il diario: una riga senza titolo
  const todayBox = section(vuota ? null : heroInfo.node || running ? 'Anche oggi' : 'In programma oggi');
  if (agenda.length) todayBox.append(list(...agenda.map((it) => agendaCell(ctx, it))));
  else if (!heroInfo.node && !running) {
    const next = nextPlanned(plan.items, addDays(today, 1));
    todayBox.append(h('div', { class: 'card' }, h('p', null, 'Niente in programma oggi.'),
      next ? h('p', { class: 'foot mt-1' }, `Prossima seduta: ${next.sessionName}, ${GIORNI_NOMI[isoWeekday(next.date) - 1]} ${formatDate(next.date)}.`) : null));
  }
  // diario del recupero (facoltativo): riguarda oggi, sta con il resto di oggi e non in fondo alla pagina
  const rec = recoveryToday(ctx, data);
  if (rec) todayBox.append(rec.classList?.contains('cell') ? list(rec) : rec);
  if (todayBox.children.length > (vuota ? 0 : 1)) root.append(todayBox);

  // ---- settimana: aderenza al programma solo quando c'è un obiettivo reale (giorni scelti o attività inserite)
  const plannedWeek = plan.items.filter((o) => o.date >= ws && o.date <= we && o.status !== 'spostata').length;
  const doneWeek = plan.items.filter((o) => o.date >= ws && o.date <= we && ['completata', 'parziale'].includes(o.status)).length + plan.extra.filter((w) => isCounted(w) && w.date >= ws && w.date <= we).length;
  const freeWeek = data.workouts.filter((w) => w.date >= ws && w.date <= we && isCounted(w) && !w.source).length;
  const gymDone = doneWeek + freeWeek;
  const evWeek = data.events.filter((e) => isActive(e) && e.type !== 'riposo' && e.date >= ws && e.date <= we);
  const evDone = evWeek.filter((e) => e.status === 'svolto').length;
  // la settimana a colpo d'occhio, in una riga: «2 di 4 sedute», i sette giorni con i pallini dello stato e, se c'è, la prossima gara
  // dei 14 giorni. Un tocco su un giorno lo apre; il resto (carico, andamento) sta in Calendario e Progressi.
  const garaVicina = inArrivo(data, today).find((e) => e.type !== 'test' && e.date <= addDays(today, 14)) || null;
  const striscia = strisciaSettimana(data, plan, ws);
  const giorniGara = garaVicina ? daysBetween(today, garaVicina.date) : 0;
  const riepilogo = [
    plannedWeek ? h('span', null, h('b', { class: 'num' }, String(gymDone)), ` di ${plannedWeek} ${plannedWeek === 1 ? 'seduta' : 'sedute'}`) : h('span', null, h('b', { class: 'num' }, String(gymDone)), gymDone === 1 ? ' seduta' : ' sedute'),
    evWeek.length ? h('span', null, h('b', { class: 'num' }, String(evDone)), ` di ${evWeek.length} attività fuori palestra`) : null,
  ].filter(Boolean);
  root.append(section('Questa settimana', { action: h('a', { href: `#/calendario/settimana/${ws}` }, 'Dettagli') },
    h('div', { class: 'card' },
      h('a', { class: 'sett-riepilogo', href: `#/calendario/settimana/${ws}` }, plannedWeek ? h('span', { class: 't-gym' }, anello(gymDone / plannedWeek, { spesso: 15 })) : null, h('span', { class: 'sett-testi' }, ...riepilogo)),
      striscia,
      !plannedWeek ? h('p', { class: 'foot mt-2' }, 'Scegli i giorni nella scheda per vedere quante sedute hai fatto rispetto a quelle previste.') : null,
      garaVicina ? h('a', { class: 'cell has-ico mt-2', href: `#/attivita/${garaVicina.id}`, style: 'padding-left:0;padding-right:0' }, tile(TIPI_EVENTO[garaVicina.type].icona, `t-${garaVicina.type}`),
        h('div', { class: 'grow' }, h('div', { class: 't' }, eventTitle(garaVicina)), h('div', { class: 's' }, `${formatDate(garaVicina.date, { weekday: true })} · ${giorniGara === 1 ? 'domani' : `tra ${giorniGara} giorni`}`)),
        icon('avanti', 'chev')) : null)));

  const modificata = rigaSettimana(ctx, data, today);
  if (modificata) root.append(h('div', { class: 'mt-3' }, list(modificata)));

  // ---- suggerimenti: il primo si legge subito, l'altro sta dietro un tocco (la pagina non si allunga)
  // allenamenti di Ultimate registrati dall'orologio (Garmin, se collegato): minuti misurati, la fatica la scrive l'utente
  const garminGiorni = await repo.listGarminGiorni().catch(() => []);
  // con la registrazione automatica spenta: le attività riconosciute (Ultimate e corsa) che non sono ancora nell'app si propongono qui;
  // accesa, sono già nel calendario (e qui si chiede solo la fatica)
  const azioniOrologio = garminGiorni.length
    ? pianoRegistrazione({ giorni: garminGiorni, events: await repo.listEvents({ withDeleted: true }), impostazioni: data.settings, today })
    : [];
  const ultimateOrologio = data.settings.garminRegistraAuto === false
    ? azioniOrologio.filter((a) => a.azione === 'crea').map(({ evento: e }) => ({ tipo: e.type, date: e.date, ids: e.garminIds, minuti: e.orologio.durataMin, ora: e.time, n: e.garminIds.length, distanzaM: e.orologio.distanzaM }))
    : [];
  const ambiguities = azioniOrologio.filter((a) => a.azione === 'da-abbinare');
  if (ambiguities.length) root.append(section('Attività da abbinare', {}, list(...ambiguities.map((a) => cell({
    title: 'Ultimate da Garmin', sub: [formatDate(a.date), a.ora, a.minuti ? a.minuti + ' min' : null].filter(Boolean).join(' · '),
    onClick: async () => {
      const ids = await chooseAction('A quale attività appartiene la traccia?', [
        ...a.candidati.map((id) => ({ label: eventTitle(data.events.find((e) => e.id === id)), value: id, icon: 'disco' })),
        { label: 'Registra come nuova attività', value: 'nuova', icon: 'piu' },
      ]);
      if (!ids) return;
      const r = await repo.registraDaOrologio({ today, scelta: { date: a.date, ids: a.ids, eventId: ids === 'nuova' ? null : ids } });
      toast(r.creati.length || r.collegati.length ? 'Attività Garmin abbinata' : 'Nessuna nuova traccia da abbinare');
      ctx.render();
    },
  })))));
  const daSalute = await suggerimentiSalute(ctx, { settings: data.settings, events: await repo.listEvents({ withDeleted: true }), profile, today, garminAttivo: garminGiorni.length > 0 }).catch(() => []);
  const hints = buildSuggestions({ today, plan: plan.items, events: data.events, workouts: data.workouts, profileEmpty: isProfileEmpty(profile), scheduleSet: scheduleSet(data), dismissed: data.settings.dismissedHints, giorniCampo: profile.giorniCampo || [], ultimateOrologio, campoInCalendario: !!data.settings.campoInCalendario, campoPause: data.settings.campoPause, settimane: settimaneDavanti(data, exMap, today) });
  // al massimo una proposta sulla scheda, dopo ciò che riguarda oggi; chiusa, non torna per due settimane
  if (current && !running) {
    const prog = data.programs.find((x) => x.id === current.id);
    const versione = prog.versions.find((v) => v.id === prog.activeVersionId);
    const contesto = versione ? contestoScheda({ program: prog, version: versione, exMap, workouts: data.workouts, events: data.events, settings: data.settings, oggi: today }) : null;
    const tenuta = versione ? tenutaScheda({ version: versione, programId: prog.id, exMap, profile: data.profile, workouts: data.workouts, interventi: contesto.interventi, novita: contesto.fase.consentiAumenti !== false, ritmo: data.tempi.ritmo, rifiutati: nonProporre(data.settings) }) : null;
    const proposta = propostaScheda({ decisioni: contesto?.decisioni || [], programId: prog.id, dismissed: data.settings.dismissedHints || [], today, tenuta });
    if (proposta) hints.push(proposta);
  }
  hints.push(...daSalute); // dopo i suggerimenti dell'app: non spingono giù quelli sulla seduta
  if (hints.length) {
    const altri = hints.slice(1);
    const altriBox = h('div', { class: 'stack mt-3', hidden: true }, altri.map((x) => hintCard(ctx, x)));
    const etichetta = `Altri suggerimenti (${altri.length})`;
    postoSuggerimento.append(section(null, {}, h('div', { class: 'stack' }, hintCard(ctx, hints[0])), altriBox,
      altri.length ? h('button', { class: 'btn sm plain mt-2 pl-1', 'aria-expanded': 'false', onClick: (ev) => { altriBox.hidden = !altriBox.hidden; ev.currentTarget.setAttribute('aria-expanded', String(!altriBox.hidden)); ev.currentTarget.textContent = altriBox.hidden ? etichetta : 'Nascondi'; } }, etichetta) : null));
  }

  avvisiPoi.forEach((n) => root.append(n)); // gli avvisi non urgenti stanno in fondo: non spingono giù la seduta
  return root;
}
